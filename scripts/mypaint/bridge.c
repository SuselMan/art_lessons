#include <stdlib.h>
#include <math.h>
#include <stdint.h>
#include "mypaint-brush.h"
#include "mypaint-tiled-surface.h"
extern void grafetto_seed(MyPaintBrush *,unsigned);
extern unsigned grafetto_tile(int,int,int);
extern void tiled_surface_process_tile(MyPaintTiledSurface *,int,int);
typedef struct {MyPaintBrush *brush;MyPaintTiledSurface surface;MyPaintSurfaceDrawDabFunction original_draw;} Kernel;
/* Krita's external eraser applies coverage regardless of the brush's
 * internally calculated alpha_eraser.  The colourize mask gate is retained. */
static int erase_draw(MyPaintSurface*s,float x,float y,float radius,float r,float g,float b,float opaque,float hardness,float alpha,float aspect,float angle,float lock,float colorize){
    Kernel*k=(Kernel*)((char*)s - __builtin_offsetof(Kernel,surface));
    if(colorize>=1.0f)return 1;
    return k->original_draw(s,x,y,radius,r,g,b,opaque,hardness,0,aspect,angle,0,0);
}
static void request_start(MyPaintTiledSurface*s,MyPaintTileRequest*r){r->buffer=(guint16*)grafetto_tile(r->tx,r->ty,r->readonly);}
static void request_end(MyPaintTiledSurface*s,MyPaintTileRequest*r){}
Kernel *grafetto_create(unsigned seed){Kernel*k=calloc(1,sizeof(Kernel));if(!k)return 0;mypaint_tiled_surface_init(&k->surface,request_start,request_end);k->brush=mypaint_brush_new();mypaint_brush_from_defaults(k->brush);grafetto_seed(k->brush,seed);return k;}
void grafetto_destroy(Kernel*k){if(k){mypaint_brush_unref(k->brush);mypaint_tiled_surface_destroy(&k->surface);free(k);}}
unsigned grafetto_alloc(unsigned n){return (unsigned)calloc(1,n);}
void grafetto_free(unsigned p){free((void*)p);}
void grafetto_base(Kernel*k,int setting,float value){mypaint_brush_set_base_value(k->brush,setting,value);}
void grafetto_mapping(Kernel*k,int setting,int input,int n){mypaint_brush_set_mapping_n(k->brush,setting,input,n);}
void grafetto_point(Kernel*k,int setting,int input,int index,float x,float y){mypaint_brush_set_mapping_point(k->brush,setting,input,index,x,y);}
void grafetto_external_erase(Kernel*k){k->original_draw=k->surface.parent.draw_dab;k->surface.parent.draw_dab=erase_draw;}
int grafetto_krita_round(float d){if(d>=0)return (int)(d+0.5f);int prior=(int)(d-1);return (int)(d-(float)prior+0.5f)+prior;}
int grafetto_krita_weight(int px,int py,float x,float y,float radius){
    double dx=(double)px-x,dy=(double)py-y,outer=radius+1.0;
    float rr=0;
    if(dx*dx+dy*dy<=outer*outer){
        float xx=(float)px+0.5f-x,yy=(float)py+0.5f-y;
        float one_over_radius2=1.0f/(radius*radius);
        rr=fmaxf((yy*yy+xx*xx)*one_over_radius2,0);
    }
    return grafetto_krita_round((1.0f-rr)*255);
}
/* Krita MyPaintSurface::getColorImpl, on the premultiplied Q15 surface. */
void grafetto_krita_sample(Kernel*k,float x,float y,float radius,float*out){
    out[0]=out[1]=out[2]=out[3]=0;
    if(!isfinite(x)||!isfinite(y)||!isfinite(radius)||radius>1000||fabsf(x)>100000000||fabsf(y)>100000000)return;
    if(radius<1)radius=1;
    int left=(int)(x-radius),top=(int)(y-radius),side=(int)(2*radius);
    int right=left+side,bottom=top+side;
    int tx0=(int)floor((double)left/64),tx1=(int)floor((double)(right-1)/64);
    int ty0=(int)floor((double)top/64),ty1=(int)floor((double)(bottom-1)/64);
    int64_t weight_sum=0,alpha_sum=0,red=0,green=0,blue=0;
    for(int ty=ty0;ty<=ty1;ty++)for(int tx=tx0;tx<=tx1;tx++){
        tiled_surface_process_tile(&k->surface,tx,ty);
        uint16_t*tile=(uint16_t*)grafetto_tile(tx,ty,2);
        if(!tile)return;
        int x0=left>tx*64?left:tx*64,x1=right<(tx+1)*64?right:(tx+1)*64;
        int y0=top>ty*64?top:ty*64,y1=bottom<(ty+1)*64?bottom:(ty+1)*64;
        for(int py=y0;py<y1;py++)for(int px=x0;px<x1;px++){
            int weight=grafetto_krita_weight(px,py,x,y,radius);
            uint16_t*p=tile+(((py-ty*64)*64+(px-tx*64))*4);
            weight_sum+=weight;alpha_sum+=(int64_t)weight*p[3];red+=(int64_t)weight*p[0];green+=(int64_t)weight*p[1];blue+=(int64_t)weight*p[2];
        }
    }
    if(weight_sum<=0||alpha_sum<=0)return;
    double values[4]={(double)red/alpha_sum,(double)green/alpha_sum,(double)blue/alpha_sum,(double)alpha_sum/(weight_sum*32768.0)};
    for(int i=0;i<4;i++){double v=fmax(0,fmin(1,values[i]));out[i]=(float)floor(v*255+0.5)/255.0f;}
}
static void krita_get_color(MyPaintSurface*s,float x,float y,float radius,float*r,float*g,float*b,float*a){
    Kernel*k=(Kernel*)((char*)s - __builtin_offsetof(Kernel,surface));float result[4];
    grafetto_krita_sample(k,x,y,radius,result);*r=result[0];*g=result[1];*b=result[2];*a=result[3];
}
void grafetto_krita_sampling(Kernel*k){k->surface.parent.get_color=krita_get_color;}
void grafetto_begin(Kernel*k){mypaint_surface_begin_atomic(&k->surface.parent);}
void grafetto_end(Kernel*k){MyPaintRectangle roi;mypaint_surface_end_atomic(&k->surface.parent,&roi);}
int grafetto_stroke_started(Kernel*k){
    return mypaint_brush_get_state(k->brush,MYPAINT_BRUSH_STATE_STROKE_STARTED)!=0;
}
int grafetto_stroke(Kernel*k,float x,float y,float p,float tx,float ty,double dt){return mypaint_brush_stroke_to(k->brush,&k->surface.parent,x,y,p,tx,ty,dt);}
/* Preserve Grafetto's exact per-input RGBA8 boundary using integer math.
 * One page contains Q15RGBA followed by its canonical RGBA8 mirror. */
void grafetto_quantize(unsigned address){
    guint16 *pixels=(guint16*)address;unsigned char *bytes=(unsigned char*)(address+64*64*8);
    for(unsigned i=0;i<64*64*4;i++){unsigned value=pixels[i]>32768?32768:pixels[i];unsigned byte=(value*255+16384)>>15;bytes[i]=byte;pixels[i]=(byte*32768+127)/255;}
}
void grafetto_unpack(unsigned address){
    guint16 *pixels=(guint16*)address;unsigned char *bytes=(unsigned char*)(address+64*64*8);
    for(unsigned i=0;i<64*64*4;i++)pixels[i]=(bytes[i]*32768+127)/255;
}
