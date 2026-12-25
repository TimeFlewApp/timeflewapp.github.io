// The working phone in the home page hero. Without this file the feed still scrolls.
// Toy rules and captions mirror PictureCard and BubblesCard in the app.
(() => {
  const phone = document.getElementById('phone');
  if (!phone) return;
  const $ = (s, el = phone) => el.querySelector(s);
  const $$ = (s, el = phone) => [...el.querySelectorAll(s)];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const feed = $('.feed'), stats = $('.stats'), slides = $$('.slide');
  const smooth = () => (reduced.matches ? 'auto' : 'smooth');
  const clamp = (n, a, b) => Math.min(b, Math.max(a, n));

  // Honest clock: runs while the phone is on screen and was touched in the last minute, like the app.
  let ms = 0, last = performance.now(), touched = last, visible = false, shown = '';
  const used = () => { touched = performance.now(); peek.forEach(a => a.cancel()); peek = []; };
  let peek = [];
  const tick = () => {
    const now = performance.now();
    if (visible && !document.hidden && now - touched < 60000) ms += Math.min(now - last, 1000);
    last = now;
    const s = Math.floor(ms / 1000), m = Math.floor(s / 60);
    const text = m ? `${m}m ${String(s % 60).padStart(2, '0')}s` : `${s}s`;
    if (text !== shown) {
      $('[data-clock]').textContent = shown = text;
      $('[data-clock-long]').textContent = `${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
      $('[data-time]').textContent = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).replace(/\s?[AP]M$/i, '');
    }
  };
  setInterval(tick, 250);
  tick();

  // One small peek at the next card, so people know it scrolls.
  let peeked = false;
  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (!visible || peeked) return;
    peeked = true;
    touched = performance.now();
    if (reduced.matches) return;
    setTimeout(() => {
      if (feed.scrollTop > 2 || performance.now() - touched < 1000) return;
      peek = slides.slice(0, 2).map(s => s.animate(
        [{ transform: 'none' }, { transform: 'translateY(-19%)', offset: .4 }, { transform: 'translateY(-19%)', offset: .55 }, { transform: 'none' }],
        { duration: 1700, easing: 'ease-in-out' }));
    }, 1300);
  }, { threshold: .5 }).observe(phone);

  // Sounds start off: this is a web page, and someone may be in a meeting.
  const sound = $('.sound'), audio = {};
  const play = name => {
    if (navigator.vibrate) navigator.vibrate(8);
    if (!audio[name]) return;
    audio[name].currentTime = 0;
    audio[name].play().catch(() => {});
  };
  sound.addEventListener('click', () => {
    const on = sound.getAttribute('aria-pressed') !== 'true';
    sound.setAttribute('aria-pressed', on);
    for (const n of ['picture-knock', 'bubble-pop']) {
      if (on) audio[n] = new Audio(`phone/${n}.m4a`); else delete audio[n];
    }
    if (on) play('bubble-pop');
  });

  const count = { swipes: 0, pops: 0, nudges: 0 };
  const bump = k => { $(`[data-${k}]`).textContent = ++count[k]; };

  // Up and down. Whole-pixel height, so the last card really is the end and the page scrolls on.
  let current = 0;
  const fit = () => {
    feed.style.flex = '';
    const height = Math.floor(feed.getBoundingClientRect().height);
    if (!height) return;
    feed.style.flex = `0 0 ${height}px`;
    feed.scrollTop = current * height;
  };
  fit();
  let width = phone.clientWidth;
  addEventListener('resize', () => { if (phone.clientWidth !== width) { width = phone.clientWidth; fit(); } });
  const goTo = i => feed.scrollTo({ top: clamp(i, 0, slides.length - 1) * feed.clientHeight, behavior: smooth() });
  feed.addEventListener('scroll', () => {
    if (feed.hidden) return;
    used();
    const i = Math.round(feed.scrollTop / feed.clientHeight);
    if (i !== current) { current = i; bump('swipes'); settleBubbles(); }
  }, { passive: true });

  // Sideways sentences.
  const tracks = $$('.track').map(track => {
    const card = track.parentElement, dots = $$('.dots i', card), bar = $('.bar', card);
    const page = () => Math.round(track.scrollLeft / track.clientWidth);
    const go = i => track.scrollTo({ left: clamp(i, 0, dots.length - 1) * track.clientWidth, behavior: smooth() });
    const draw = () => {
      const p = page();
      bar.style.setProperty('--p', track.scrollLeft / track.clientWidth);
      dots.forEach((d, i) => { d.classList.toggle('now', i === p); d.classList.toggle('was', i !== p); });
    };
    track.addEventListener('scroll', () => { used(); draw(); }, { passive: true });
    card.addEventListener('click', () => go(page() === dots.length - 1 ? 0 : page() + 1));
    draw();
    return { track, page, go, slide: card.parentElement };
  });

  feed.addEventListener('keydown', e => {
    const t = tracks.find(t => t.slide === slides[current]);
    const step = { ArrowDown: 1, PageDown: 1, ArrowUp: -1, PageUp: -1 }[e.key];
    const side = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (step && slides[current + step]) { e.preventDefault(); goTo(current + step); }
    else if (side && t) { e.preventDefault(); t.go(t.page() + side); }
  });

  // Mouse drag. Touch and trackpads already scroll natively.
  let drag = null, dragged = false, restore = 0;
  feed.addEventListener('pointerdown', e => {
    used();
    dragged = false;
    if (e.pointerType !== 'mouse' || e.button) return;
    drag = { x: e.clientX, y: e.clientY, at: performance.now(), track: tracks.find(t => t.track.parentElement.contains(e.target)) };
  });
  addEventListener('pointermove', e => {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.el) {
      if (Math.hypot(dx, dy) < 8) return;
      drag.side = Math.abs(dx) > Math.abs(dy) && !!drag.track;
      drag.el = drag.side ? drag.track.track : feed;
      drag.from = drag.side ? drag.track.page() : current;
      dragged = true;
      clearTimeout(restore);
      drag.el.style.scrollSnapType = 'none';
      phone.classList.add('dragging');
    }
    if (drag.side) drag.el.scrollLeft = drag.from * drag.el.clientWidth - dx;
    else drag.el.scrollTop = drag.from * drag.el.clientHeight - dy;
  });
  const drop = e => {
    if (!drag) return;
    const d = drag;
    drag = null;
    if (!d.el) return;
    phone.classList.remove('dragging');
    const move = d.side ? d.x - e.clientX : d.y - e.clientY;
    const size = d.side ? d.el.clientWidth : d.el.clientHeight;
    const flick = Math.abs(move) > 24 && performance.now() - d.at < 350;
    const to = d.from + (flick || Math.abs(move) > size * .25 ? Math.sign(move) : 0);
    if (d.side) d.track.go(to); else goTo(to);
    restore = setTimeout(() => { feed.style.scrollSnapType = ''; tracks.forEach(t => { t.track.style.scrollSnapType = ''; }); }, 700);
  };
  addEventListener('pointerup', drop);
  addEventListener('pointercancel', drop);
  // A drag is not a tap.
  feed.addEventListener('click', e => { if (dragged) { e.stopPropagation(); e.preventDefault(); dragged = false; } }, true);
  feed.addEventListener('dragstart', e => e.preventDefault());

  // The crooked picture. The artwork already leans, so 0 is crooked and -6 is straight.
  const picture = $('.picture'), pear = $('.pear'), pictureCaption = picture.nextElementSibling;
  const angles = [0, -10, -4, -7, -6];
  const pictureLines = ['Just a little to the left.', 'Now a little to the other left.', 'We were closer before.', 'The wall is clearly at fault.', 'The frame is straight. The pear disagrees.'];
  let taps = 0, angle = 0, speed = 0, frame = 0;
  const swing = then => {
    const target = angles[Math.min(taps, 4)];
    const now = performance.now();
    // Same spring as the app: stiffness 150, damping 11, mass 0.8.
    for (let left = Math.min(now - then, 50) / 1000; left > 0; left -= .004) {
      const dt = Math.min(left, .004);
      speed += (-150 * (angle - target) - 11 * speed) / .8 * dt;
      angle += speed * dt;
    }
    if (reduced.matches || (Math.abs(angle - target) < .02 && Math.abs(speed) < .05)) { angle = target; speed = 0; }
    picture.style.transform = `rotate(${angle}deg)`;
    frame = angle === target ? 0 : requestAnimationFrame(() => swing(now));
  };
  picture.addEventListener('click', () => {
    used();
    taps++;
    bump('nudges');
    play('picture-knock');
    pictureCaption.textContent = pictureLines[Math.min(taps, 4)];
    pear.style.transform = taps < 4 ? '' : `rotate(${taps % 2 ? -8 : 8}deg)`;
    cancelAnimationFrame(frame);
    swing(performance.now() - 16);
  });

  // Six bubbles. The last one popped always comes back.
  const bubbles = $$('.bubbles button'), bubbleCaption = $('.bubbles').nextElementSibling;
  const popLines = ['Six bubbles. One has other plans.', 'A small problem, successfully flattened.', 'Two fewer things to worry about.', 'Halfway to a very small achievement.', 'This is going straight on the résumé.', 'One left. It looks suspicious.'];
  const flatLines = ['All popped. One won’t stay that way.', 'It’s planning another comeback.', 'Same bubble. Same unfinished business.'];
  const backLines = ['It’s inflating itself. Of course.', 'Same bubble. A fresh objection.', 'That one has commitment issues.', 'At this point, it lives here.'];
  const isPopped = b => b.classList.contains('popped');
  const bubbleSlide = slides.indexOf($('.bubbles').parentElement);
  let stubborn = null, returns = 0, timer = 0, inflating = false;
  function settleBubbles() {
    clearTimeout(timer);
    if (current !== bubbleSlide || !bubbles.every(isPopped)) return;
    timer = setTimeout(() => {
      stubborn.classList.remove('popped');
      label(stubborn);
      bubbleCaption.textContent = backLines[Math.min(returns++, 3)];
      inflating = true;
      setTimeout(() => { inflating = false; }, reduced.matches ? 0 : 650);
    }, 1800);
  }
  const label = b => b.setAttribute('aria-label', `Bubble ${bubbles.indexOf(b) + 1}, ${isPopped(b) ? 'popped' : 'inflated'}`);
  bubbles.forEach(b => b.addEventListener('click', () => {
    if (isPopped(b) || inflating) return;
    used();
    b.classList.add('popped');
    label(b);
    bump('pops');
    play('bubble-pop');
    const flat = bubbles.filter(isPopped).length;
    if (flat === 6) stubborn = stubborn || b;
    bubbleCaption.textContent = flat === 6 ? flatLines[Math.min(returns, 2)] : popLines[flat];
    settleBubbles();
  }));

  // Tabs.
  const tabs = $$('[data-tab]');
  tabs.forEach(tab => tab.addEventListener('click', () => {
    used();
    const name = tab.dataset.tab, again = tab.getAttribute('aria-pressed') === 'true';
    if (name === 'feed' && again) return goTo(0);
    const at = current;
    tabs.forEach(t => t.setAttribute('aria-pressed', t === tab));
    feed.hidden = name !== 'feed';
    stats.hidden = name !== 'stats';
    if (!feed.hidden) { current = at; fit(); }
  }));
  $('.again').addEventListener('click', () => goTo(0));
})();
