/* =========================================================================
   The phone's top bar, filter row and tab bar
   =========================================================================
   Below 640px the bucket bar is put away by board.css and these take its
   place (BoardUI.PhoneChrome, kanban/ui/HeaderBars.tsx). The top bar is the
   shared one, still there, with no tabs of its own.
   This file only reads the board and answers back, and it answers by clicking
   the control the desktop bars already own, so a handler there changes both:
   the views through the strip's own buttons and the buckets through the bucket
   toggles. Those controls stay in the page, hidden, for exactly that.

   Drawn at every width and hidden by CSS above 640px, like the column strip,
   so there is no width check here to keep in step with the stylesheet. */

function phoneClick(sel){
  const el = document.querySelector(sel);
  if (el && !el.disabled) el.click();
  renderPhoneChrome();
}

/* The bucket strip as the desktop drew it, so the counts and colours are the
   ones already worked out rather than a second tally. */
function phoneBuckets(){
  return [...document.querySelectorAll('#bucketFilters [data-slot=segmented-control] button')].map(b => {
    const countEl = b.querySelector('[data-slot=segment-count]');
    const colour = b.dataset.color;
    return {
      key: b.dataset.value,
      label: [...b.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join('').trim(),
      on: b.getAttribute('aria-pressed') === 'true',
      count: countEl ? Number(countEl.textContent) : undefined,
      colour: colour || undefined
    };
  });
}

function phoneToggles(){
  const out = [];
  const mine = document.querySelector('#mineChip');
  if (mine && state.who) {
    const on = mine.getAttribute('aria-pressed') === 'true';
    out.push({ id: 'mine', label: on ? mine.textContent : (mine.hidden ? 'Nothing is yours' : mine.textContent),
               on, disabled: mine.hidden && !on, onClick: () => phoneClick('#mineChip') });
  }
  return out;
}

function renderPhoneChrome(){
  const host = $('#phoneChrome');
  if (!host || typeof BoardUI === 'undefined' || !BoardUI.PhoneChrome) return;
  const filterable = !!state.doc && !$('#bucketFilters').classList.contains('hidden');
  BoardUI.mount(host, BoardUI.h(BoardUI.PhoneChrome, {
    hidden: !state.doc,
    views: viewDefs().filter(d => !d.sep),
    view: state.view,
    /* The shared bar draws no tabs on a phone, so a view is picked the way a tab
       link does it: by the hash, which 25-archiving.js already listens to. */
    onView: id => { location.hash = '#' + id; renderPhoneChrome(); },
    showFilters: filterable,
    query: state.query || '',
    onSearch: q => { const el = $('#q'); el.value = q; el.dispatchEvent(new Event('input', { bubbles: true })); renderPhoneChrome(); },
    buckets: phoneBuckets,
    onBucket: key => phoneClick('#bucketFilters [data-value="' + key + '"]'),
    toggles: phoneToggles,
    ask: state.doc && typeof claudeOn === 'function' && claudeOn() ? { open: !!fp && fp.kind === 'list', onOpen: fpOpenList } : undefined,
    onEditBuckets: document.querySelector('#editBuckets') && !$('#editBuckets').classList.contains('hidden')
      ? () => phoneClick('#editBuckets') : null
  }));
}
