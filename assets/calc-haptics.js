/* iOS supplies feedback for a direct tap on a native switch. Keep the
   calculator button as the keyboard and accessibility target. */
(() => {
  'use strict';
  if (typeof navigator.vibrate === 'function') return;
  const ios = navigator.standalone === true || /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (!ios || !('switch' in document.createElement('input'))) return;

  const controls = document.getElementById('scientificControls');
  function syncKeys() {
    for (const button of controls.querySelectorAll('button')) {
      if (button.querySelector('.scientific-haptic-surface')) continue;
      const pulse = document.createElement('input');
      pulse.type = 'checkbox';
      pulse.setAttribute('switch','');
      pulse.setAttribute('aria-hidden','true');
      pulse.tabIndex = -1;
      pulse.className = 'scientific-haptic-surface';
      Object.assign(pulse.style,{
        position:'absolute',inset:'0',width:'100%',height:'100%',margin:'0',
        opacity:'0',zIndex:'1',borderRadius:'inherit',touchAction:'manipulation',
        cursor:'inherit',webkitTapHighlightColor:'transparent'
      });
      // The original click bubbles to the existing key handler exactly once.
      button.append(pulse);
    }
  }
  syncKeys();
  // Tools creates keys after startup and replaces the switcher's text on Shift.
  new MutationObserver(syncKeys).observe(controls,{childList:true,subtree:true});
})();
