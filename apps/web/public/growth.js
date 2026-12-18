// Fixed vocabulary only. Never forward the page URL, referrer or arbitrary UTM values.
;(() => {
  try {
    const consent = document.getElementById('growth-consent')
    const preference = 'grafetto.measure'
    const identity = 'grafetto.visitor'
    const blocked =
      navigator.webdriver ||
      navigator.doNotTrack === '1' ||
      navigator.globalPrivacyControl ||
      localStorage.getItem('grafetto.noStats') === '1'
    if (consent) {
      consent.checked = !blocked && localStorage.getItem(preference) === '1'
      consent.disabled = !!blocked
      consent.addEventListener('change', () => {
        localStorage.setItem(preference, consent.checked ? '1' : '0')
        localStorage.removeItem(identity)
        sessionStorage.removeItem('grafetto.campaign')
        location.reload()
      })
    }
    if (blocked || localStorage.getItem(preference) === '0') return
    const params = new URLSearchParams(location.search)
    const source = params.get('utm_source')
    const campaign = params.get('utm_campaign')
    const key = 'grafetto.campaign'
    const content = params.get('utm_content') || ''
    const post =
      /^\d{4}-\d{2}-\d{2}_[a-z]+_[a-z]+_[a-z][a-z0-9]{0,15}$/.test(content) &&
      content.split('_')[1] === source &&
      'beta_' + content.split('_')[2] === campaign
        ? content
        : ''
    if (source !== null || campaign !== null) {
      const known = 'telegram vk youtube pinterest x discord dtf pikabu reddit instagram threads bluesky tiktok'
        .split(' ')
        .includes(source)
      const topic = 'beta_class beta_krita beta_graphite beta_duet beta_review beta_export beta_lesson'
        .split(' ')
        .includes(campaign)
      sessionStorage.setItem(
        key,
        JSON.stringify({
          source: known ? source : 'direct',
          campaign: known && topic ? campaign : 'none',
          post: known && topic ? post : '',
        }),
      )
    }
    const tags = JSON.parse(sessionStorage.getItem(key) || '{"source":"direct","campaign":"none"}')
    const seen = new Set()
    function record(event) {
      try {
        const opted = localStorage.getItem(preference)
        if (opted === '0' || localStorage.getItem('grafetto.noStats') === '1') return
        let visitor
        if (opted === '1') {
          const saved = JSON.parse(localStorage.getItem(identity) || 'null')
          visitor = saved && saved.until > Date.now() ? saved.id : crypto.randomUUID().replaceAll('-', '')
          if (visitor !== saved?.id)
            localStorage.setItem(identity, JSON.stringify({ id: visitor, until: Date.now() + 90 * 86400000 }))
        }
        const id = [
          'grafetto',
          visitor ? 'opt' : 'tab',
          tags.post,
          new Date().toISOString().slice(0, 10),
          tags.source,
          tags.campaign,
          event,
        ].join('.')
        if (seen.has(id) || sessionStorage.getItem(id)) return
        seen.add(id)
        sessionStorage.setItem(id, '1')
        fetch('/api/growth', {
          method: 'POST',
          credentials: visitor ? 'same-origin' : 'omit',
          referrerPolicy: 'no-referrer',
          keepalive: true,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            source: tags.source,
            campaign: tags.campaign,
            event,
            visitor,
            post: visitor ? tags.post : undefined,
          }),
        })
          .then((res) => {
            if (!res.ok) throw Error()
          })
          .catch(() => {
            seen.delete(id)
            try {
              sessionStorage.removeItem(id)
            } catch {
              /* storage disabled */
            }
          })
      } catch {
        /* telemetry must not affect drawing */
      }
    }
    const stage = document.currentScript.dataset.stage
    if (stage) record(stage)
    for (const stage of ['editor', 'draw']) window.addEventListener('grafetto:' + stage, () => record(stage))
  } catch {
    /* storage unavailable */
  }
})()
