// Fixed vocabulary only. Never forward the page URL, referrer or arbitrary UTM values.
;(() => {
  try {
    localStorage.removeItem('grafetto.visitor')
    const blocked = () =>
      navigator.webdriver ||
      navigator.doNotTrack === '1' ||
      navigator.globalPrivacyControl ||
      localStorage.getItem('grafetto.noStats') === '1' ||
      localStorage.getItem('grafetto.measure') === '0'
    if (blocked()) return
    const params = new URLSearchParams(location.search)
    const source = params.get('utm_source')
    const campaign = params.get('utm_campaign')
    const content = params.get('utm_content') || ''
    const post =
      /^\d{4}-\d{2}-\d{2}_[a-z]+_[a-z]+_[a-z][a-z0-9]{0,15}$/.test(content) &&
      content.split('_')[1] === source &&
      'beta_' + content.split('_')[2] === campaign
        ? content
        : ''
    const known = 'telegram vk youtube pinterest x discord dtf pikabu reddit instagram threads bluesky tiktok'
      .split(' ')
      .includes(source)
    const topic = 'beta_class beta_krita beta_graphite beta_duet beta_review beta_export beta_lesson'
      .split(' ')
      .includes(campaign)
    const tags = {
      source: known ? source : 'direct',
      campaign: known && topic ? campaign : 'none',
      post: known && topic ? post : '',
    }
    const seen = new Set()
    function record(event) {
      try {
        if (blocked()) return
        const id = new Date().toISOString().slice(0, 10) + event
        if (seen.has(id)) return
        seen.add(id)
        fetch('/api/growth', {
          method: 'POST',
          credentials: 'omit',
          referrerPolicy: 'no-referrer',
          keepalive: true,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...tags, event }),
        })
          .then((res) => {
            if (!res.ok) seen.delete(id)
          })
          .catch(() => seen.delete(id))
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
