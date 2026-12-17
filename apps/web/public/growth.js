// Fixed vocabulary only. Never forward the page URL, referrer or arbitrary UTM values.
(() => {
  try {
    if (navigator.doNotTrack === '1' || navigator.globalPrivacyControl || localStorage.getItem('grafetto.noStats') === '1') return
    const params = new URLSearchParams(location.search)
    const source = params.get('utm_source')
    const campaign = params.get('utm_campaign')
    const key = 'grafetto.campaign'
    if (source !== null || campaign !== null) {
      const known = 'telegram vk youtube pinterest x discord dtf pikabu reddit instagram threads bluesky tiktok'.split(' ').includes(source)
      const topic = 'beta_class beta_krita beta_graphite beta_duet beta_review beta_export beta_lesson'.split(' ').includes(campaign)
      sessionStorage.setItem(key, JSON.stringify({source: known ? source : 'direct', campaign: known && topic ? campaign : 'none'}))
    }
    const tags = JSON.parse(sessionStorage.getItem(key) || '{"source":"direct","campaign":"none"}')
    const seen = new Set()
    function record(event) {
      try {
        const id = ['grafetto',new Date().toISOString().slice(0,10),tags.source,tags.campaign,event].join('.')
        if (seen.has(id) || sessionStorage.getItem(id)) return
        seen.add(id)
        sessionStorage.setItem(id,'1')
        fetch('/api/growth',{ method:'POST', credentials:'omit', referrerPolicy:'no-referrer', keepalive:true,
          headers:{'Content-Type':'application/json'}, body:JSON.stringify({source:tags.source,campaign:tags.campaign,event})
        }).then(res => { if (!res.ok) throw Error() }).catch(() => {
          seen.delete(id)
          try { sessionStorage.removeItem(id) } catch { /* storage disabled */ }
        })
      } catch { /* telemetry must not affect drawing */ }
    }
    const stage = document.currentScript.dataset.stage
    if (stage) record(stage)
    for (const stage of ['editor','draw']) window.addEventListener('grafetto:'+stage, () => record(stage))
  } catch { /* storage unavailable */ }
})()
