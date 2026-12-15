'use strict';

(() => {
  const $ = (selector) => document.querySelector(selector);
  const $$ = (selector) => [...document.querySelectorAll(selector)];
  const data = window.TERRAZOOM_DATA;
  const names = {input:'Sentinel-2 input',esrgan:'ESRGAN',stablesr:'StableSR',diffusionsat:'DiffusionSat',difffusr:'DiffFuSR',atd:'ATD',rgt:'RGT',cfat:'CFAT',camixer:'CAMixer',srno:'SRNO',bidiff:'BiDiff',upsr:'UPSR',sed:'SeD',onestep:'Ours (1-step)',ours:'TerraZoom-RAE',reference:'Ground truth',noaug:'Ours without GSD augmentation'};

  function announce(message) { $('#comparison-status').textContent = message; }
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  function comparison(element, {autoplay = false} = {}) {
    let x = 50, y = 50, pointer = null;
    const isFour = () => element.classList.contains('compare-four');
    function set(nextX = x, nextY = y) {
      x = Math.max(0, Math.min(100, nextX));
      y = Math.max(0, Math.min(100, nextY));
      element.style.setProperty('--x', `${x}%`);
      element.style.setProperty('--y', `${y}%`);
      coverLabels();
    }
    // Hide a corner label as soon as a divider crosses it, so a label never
    // sits over another method's quadrant.
    function coverLabels() {
      if (!isFour()) return;
      const width = element.clientWidth, height = element.clientHeight;
      if (!width) return;
      const px = x / 100 * width, py = y / 100 * height, margin = 2;
      for (const label of element.querySelectorAll('.compare-label')) {
        const left = label.offsetLeft, top = label.offsetTop;
        const right = left + label.offsetWidth, bottom = top + label.offsetHeight;
        const onLeft = label.matches('.label-tl, .label-bl'), onTop = label.matches('.label-tl, .label-tr');
        const inside = (onLeft ? right <= px - margin : left >= px + margin) && (onTop ? bottom <= py - margin : top >= py + margin);
        label.classList.toggle('is-covered', !inside);
      }
    }
    // Idle sweep: the crossing point follows a slow Lissajous path until the
    // viewer takes over, then eases back onto the path after they leave. The
    // path is a function of page time, so every autoplaying viewer stays in sync.
    const sweep = {frame: null, blend: null, visible: false, engaged: false, resumeTimer: null};
    const path = t => [50 + 26 * Math.sin(2 * Math.PI * t / 10), 50 + 24 * Math.sin(2 * Math.PI * t / 7 + 0.8)];
    function tick(time) {
      const [px, py] = path(time / 1000);
      if (sweep.blend) {
        const k = Math.min(1, (time - sweep.blend.time) / 900), e = k * k * (3 - 2 * k);
        set(sweep.blend.x + (px - sweep.blend.x) * e, sweep.blend.y + (py - sweep.blend.y) * e);
        if (k === 1) sweep.blend = null;
      } else set(px, py);
      sweep.frame = requestAnimationFrame(tick);
    }
    function updateSweep() {
      const run = autoplay && sweep.visible && !sweep.engaged && !document.hidden && !reducedMotion.matches;
      if (run && sweep.frame === null) {
        sweep.blend = {x, y, time: performance.now()};
        sweep.frame = requestAnimationFrame(tick);
      } else if (!run && sweep.frame !== null) {
        cancelAnimationFrame(sweep.frame);sweep.frame = null;
      }
    }
    function engage() {clearTimeout(sweep.resumeTimer);sweep.engaged = true;updateSweep();}
    function release(delay) {
      clearTimeout(sweep.resumeTimer);
      sweep.resumeTimer = setTimeout(() => {sweep.engaged = false;updateSweep();}, delay);
    }
    if (autoplay) {
      new IntersectionObserver(([entry]) => {sweep.visible = entry.isIntersecting;updateSweep();}).observe(element);
      document.addEventListener('visibilitychange', updateSweep);
      reducedMotion.addEventListener?.('change', updateSweep);
    }
    function move(event) {
      const rect = element.getBoundingClientRect();
      set(100 * (event.clientX - rect.left) / rect.width,
          isFour() ? 100 * (event.clientY - rect.top) / rect.height : 50);
    }
    function describe() {
      announce(`Divider at ${Math.round(x)} percent horizontally${isFour() ? ` and ${Math.round(y)} percent vertically` : ''}.`);
    }
    // Mouse comparisons follow hover. Touch pointers capture a drag and keep
    // their position after release.
    element.addEventListener('pointerenter', (event) => {
      if (event.pointerType === 'mouse' && pointer === null) {engage();move(event);}
    });
    element.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 || pointer !== null) return;
      engage();
      if (event.pointerType === 'mouse') {
        move(event);
        return;
      }
      pointer = event.pointerId;
      element.setPointerCapture(pointer);
      element.classList.add('dragging');
      move(event);
    });
    element.addEventListener('pointermove', (event) => {
      if (event.pointerId === pointer || (pointer === null && event.pointerType === 'mouse')) move(event);
    });
    element.addEventListener('pointerleave', (event) => {
      if (event.pointerType !== 'mouse' || pointer !== null) return;
      if (autoplay) release(0);
      else set(50,50);
    });
    function finish(event) {
      if (event.pointerId !== pointer) return;
      element.classList.remove('dragging');
      pointer = null;
      describe();
      if (autoplay) release(3000);
    }
    element.addEventListener('pointerup', finish);
    element.addEventListener('pointercancel', finish);
    element.addEventListener('lostpointercapture', () => {pointer = null;element.classList.remove('dragging');});
    element.addEventListener('dragstart', (event) => event.preventDefault());
  }

  comparison($('#hero-compare'), {autoplay:true});
  comparison($('#hero-compare-secondary'), {autoplay:true});
  // Results fill each column top to bottom (rowsPerColumn); repeated cycles keep scrolling seamless.
  if (data) {
    function options(select, keys, preferred) {
      select.replaceChildren(...keys.map(key => new Option(names[key],key)));
      select.value = keys.includes(preferred) ? preferred : keys.includes('esrgan') ? 'esrgan' : keys[0];
    }
    const groups = [
      {key:'fmow',title:'fMoW-Sentinel',defaultRight:'diffusionsat'},
      {key:'worldstrat',title:'WorldStrat',defaultRight:'esrgan'},
      {key:'geosr',title:'GeoSR-Bench',defaultRight:'sed'}
    ];
    for (const group of groups) {
      const section = document.createElement('section');
      section.className = 'result-group';section.dataset.dataset = group.key;section.id = `results-${group.key}`;
      section.setAttribute('aria-label',`${group.title} comparisons`);
      section.hidden = group.key !== 'fmow';
      const track = document.createElement('div');track.className = 'results-track';
      const viewport = document.createElement('div');viewport.className = 'results-window';viewport.append(track);
      track.setAttribute('role','region');track.setAttribute('aria-roledescription','carousel');
      track.setAttribute('aria-label',`${group.title} looping results. Scroll horizontally or use the navigation buttons.`);
      // Scenes shown in the teaser (data-scene on each hero viewer) are left out of the gallery.
      const teaserScenes = new Set($$('.hero-compare[data-scene]').map(viewer => viewer.dataset.scene));
      const scenes = data.scenes.filter(sample => sample.dataset === group.key && !teaserScenes.has(sample.id));
      // The top-left quadrant is always the Sentinel-2 input; only the top-right method is selectable.
      const fixedLeft = 'input';
      const methods = [...new Set(scenes.flatMap(scene => Object.keys(scene.images)))].filter(key => !['ours','reference',fixedLeft].includes(key));
      const toolbar = document.createElement('div');toolbar.className = 'dataset-methods';
      toolbar.innerHTML = '<label>Top right<select class="method-b"></select></label><p class="interaction-hint">Hover to compare</p>';
      const methodB = toolbar.querySelector('.method-b');
      methodB.setAttribute('aria-label',`${group.title}: top right method for all comparisons`);
      options(methodB,methods,group.defaultRight);
      let appliedMethods = [fixedLeft,methodB.value], renderId = 0;
      const comparisons = [];
      // Set rowsPerColumn to 2 (and .results-column rows in site.css) for the two-row layout.
      // Three results per page, or one on phones; rows stack within a column.
      const phoneLayout = matchMedia('(max-width: 640px)'), rowsPerColumn = 1;
      let columnsPerPage = phoneLayout.matches ? 1 : 3, imagesPerPage = columnsPerPage*rowsPerColumn, shownEntries = comparisons;
      let columns = [], cycleLength = 0, current = 0, physical = 0, pending = null, scrollTimer;
      for (const scene of scenes) {
        const card = document.createElement('article');card.className = 'comparison-card';card.dataset.scene = scene.id;card.dataset.original = 'true';
        card.innerHTML = `
          <div class="compare compare-four result-compare" role="group" style="--x:50%;--y:50%">
            <img class="compare-image quadrant quadrant-tl" width="512" height="512" loading="lazy" decoding="async" alt="">
            <img class="compare-image quadrant quadrant-tr" width="512" height="512" loading="lazy" decoding="async" alt="">
            <img class="compare-image quadrant quadrant-bl" width="512" height="512" loading="lazy" decoding="async" alt="">
            <img class="compare-image quadrant quadrant-br" width="512" height="512" loading="lazy" decoding="async" alt="">
            <span class="compare-label label-tl"></span><span class="compare-label label-tr"></span><span class="compare-label label-bl"></span><span class="compare-label label-br label-ours"></span>
            <span class="divider divider-x" aria-hidden="true"></span><span class="divider divider-y" aria-hidden="true"></span>
            <span class="compare-handle" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 4v16M4 12h16M9 7l3-3 3 3M9 17l3 3 3-3M7 9l-3 3 3 3M17 9l3 3-3 3"/></svg></span>
          </div>`;
        const find = selector => card.querySelector(selector);
        const viewer = find('.compare');
        comparison(viewer);
        viewer.setAttribute('aria-label',`Four-way comparison of ${scene.title}. Hover to compare.`);
        const replicas = [card];
        function applyImages(keys) {
          for (const target of replicas) {
          [...keys,'reference','ours'].forEach((key,i) => {
            const position = ['tl','tr','bl','br'][i];
            const img = target.querySelector(`img.quadrant-${position}`), source = scene.images[key];
            img.src = source;img.alt = `${names[key]}: ${scene.title}, ${scene.detail}`;
            target.querySelector(`.label-${position}`).textContent = names[key];
          });
          }
        }
        applyImages(appliedMethods);
        comparisons.push({scene,card,replicas,applyImages});
      }
      async function renderImages() {
        const id = ++renderId, keys = [fixedLeft,methodB.value];
        section.setAttribute('aria-busy','true');
        try {
          const matching = comparisons.filter(({scene}) => keys.every(key => scene.images[key]));
          if (!matching.length) throw new Error('No examples contain both selected methods.');
          const sources = [...new Set(matching.flatMap(({scene}) => keys.map(key => scene.images[key])))];
          await Promise.all(sources.map(source => {const img = new Image();img.src = source;return img.decode();}));
          if (id !== renderId) return;
          matching.forEach(({applyImages}) => applyImages(keys));appliedMethods = keys;rebuildPages(matching);
          announce(`Showing ${matching.length} ${group.title} comparisons with ${names[keys[1]]} at the top right.`);
        } catch(error) {
          if (id !== renderId) return;
          methodB.value = appliedMethods[1];
          announce(`A ${group.title} comparison image could not be loaded. Please try again.`);
          console.error('Comparison image failed to load',error);
        } finally {if (id === renderId) section.removeAttribute('aria-busy');}
      }
      methodB.addEventListener('change',renderImages);
      const pager = document.createElement('nav');pager.className = 'results-pager';
      pager.setAttribute('aria-label',`${group.title} result navigation`);
      const previous = document.createElement('button'), next = document.createElement('button');
      previous.type = next.type = 'button';previous.className = next.className = 'page-arrow';
      previous.setAttribute('aria-label','Previous results');next.setAttribute('aria-label','Next results');
      previous.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14 6-6 6 6 6"/></svg>';
      next.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m10 6 6 6-6 6"/></svg>';
      const dots = document.createElement('div');dots.className = 'page-dots';
      const mod = (value, length) => ((value % length) + length) % length;
      function stepWidth() {return columns.length > 1 ? columns[1].getBoundingClientRect().left - columns[0].getBoundingClientRect().left : 0;}
      function updatePage(index) {
        physical = index;current = mod(Math.round(index/columnsPerPage),dots.children.length);
        [...dots.children].forEach((dot,i) => {
          const selected = String(i === current);
          if (dot.getAttribute('aria-current') !== selected) dot.setAttribute('aria-current',selected);
        });
        columns.forEach((column,i) => {
          const active = i >= physical && i < physical+columnsPerPage;
          column.inert = !active;column.setAttribute('aria-hidden',String(!active));
        });
      }
      function settleLoop() {
        const step = stepWidth();if (!step) return;
        // Ignore intermediate columns during an animated page transition.
        if (pending !== null && Math.abs(track.scrollLeft-pending*step) > 2) return;
        clearTimeout(scrollTimer);pending = null;
        const index = Math.round(track.scrollLeft / step / columnsPerPage)*columnsPerPage;
        const centered = 2*cycleLength + mod(index,cycleLength);
        updatePage(centered);
        if (Math.abs(track.scrollLeft-centered*step) > 1) track.scrollTo({left:centered*step,behavior:'instant'});
      }
      function goToPhysical(index, instant = false) {
        const step = stepWidth();if (!step) return;
        clearTimeout(scrollTimer);pending = index;
        updatePage(index);
        track.scrollTo({left:index*step,behavior:instant || matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'});
      }
      function centerCycle() {
        const centered = 2*cycleLength + mod(physical,cycleLength), shift = centered-physical;
        if (!shift) return;
        // Rebase repeated pages without changing the images or selected dot.
        const position = track.scrollLeft+shift*stepWidth();
        updatePage(centered);pending = centered;
        track.scrollTo({left:position,behavior:'instant'});
      }
      function goTo(index) {
        centerCycle();
        const candidates = Array.from({length:5},(_,copy) => index*columnsPerPage+cycleLength*copy);
        const target = candidates.reduce((best,value) => Math.abs(value-physical) < Math.abs(best-physical) ? value : best);
        goToPhysical(target);
      }
      function rebuildPages(entries) {
        shownEntries = entries;
        clearTimeout(scrollTimer);
        current = 0;pending = null;columns = [];track.replaceChildren();dots.replaceChildren();
        entries.forEach(entry => entry.replicas.splice(0,entry.replicas.length,entry.card));
        // Each dot always shows the same six slots. Fill the final page with
        // the opening images so both rows stay complete across the loop.
        const pageCount = Math.ceil(entries.length/imagesPerPage);
        const cycle = Array.from({length:pageCount*imagesPerPage},(_,index) => entries[index%entries.length]);
        cycleLength = cycle.length / rowsPerColumn;
        for (let copy = 0;copy < 5;copy++) {
          for (let offset = 0;offset < cycle.length;offset += rowsPerColumn) {
            const column = document.createElement('div');column.className = 'results-column';
            column.dataset.column = String(offset/rowsPerColumn);column.dataset.copy = String(copy);
            column.classList.toggle('page-start',offset%imagesPerPage === 0);
            column.setAttribute('role','group');column.setAttribute('aria-label',`Result${rowsPerColumn > 1 ? 's' : ''} ${Array.from({length:rowsPerColumn},(_,i) => (offset+i)%entries.length+1).join(' and ')} of ${entries.length}`);
            for (let i = offset;i < offset+rowsPerColumn;i++) {
              const entry = cycle[i];let card = entry.card;
              if (copy !== 2 || i >= entries.length) {
                card = entry.card.cloneNode(true);delete card.dataset.original;
                const viewer = card.querySelector('.compare');viewer.style.setProperty('--x','50%');viewer.style.setProperty('--y','50%');
                comparison(viewer);entry.replicas.push(card);
              }
              column.append(card);
            }
            columns.push(column);track.append(column);
          }
        }
        for (let index = 0;index < pageCount;index++) {
          const dot = document.createElement('button');dot.type = 'button';
          dot.setAttribute('aria-label',`Show page ${index+1} of ${pageCount}`);
          dot.addEventListener('click',() => goTo(index));dots.append(dot);
        }
        updatePage(2*cycleLength);goToPhysical(2*cycleLength,true);
      }
      // Arrows at both sides of the gallery mirror the pager arrows below it.
      const sidePrevious = previous.cloneNode(true), sideNext = next.cloneNode(true);
      sidePrevious.classList.add('side-arrow','side-previous');sideNext.classList.add('side-arrow','side-next');
      const showPrevious = () => {centerCycle();goToPhysical(physical-columnsPerPage);};
      const showNext = () => {centerCycle();goToPhysical(physical+columnsPerPage);};
      [previous,sidePrevious].forEach(button => button.addEventListener('click',showPrevious));
      [next,sideNext].forEach(button => button.addEventListener('click',showNext));
      const stage = document.createElement('div');stage.className = 'results-stage';
      stage.append(viewport,sidePrevious,sideNext);
      track.addEventListener('scroll',() => {
        clearTimeout(scrollTimer);scrollTimer = setTimeout(settleLoop,180);
      },{passive:true});
      for (const event of ['wheel','pointerdown']) track.addEventListener(event,() => {pending = null;},{passive:true});
      track.addEventListener('scrollend',settleLoop);
      new ResizeObserver(() => {
        if (!section.hidden && columns.length) goToPhysical(2*cycleLength+current*columnsPerPage,true);
      }).observe(track);
      phoneLayout.addEventListener('change',() => {
        columnsPerPage = phoneLayout.matches ? 1 : 3;imagesPerPage = columnsPerPage*rowsPerColumn;rebuildPages(shownEntries);
      });
      pager.append(previous,dots,next);section.append(toolbar,stage,pager);rebuildPages(comparisons);
      $('#all-results').append(section);
    }
    $$('.dataset-tabs [data-dataset]').forEach(button => button.addEventListener('click',() => {
      $$('.dataset-tabs [data-dataset]').forEach(peer => peer.setAttribute('aria-pressed',String(peer === button)));
      $$('.result-group').forEach(section => {section.hidden = section.dataset.dataset !== button.dataset.dataset;});
      announce(`Showing ${button.textContent} comparisons.`);
    }));

    // Each GSD sweep is one short MP4: frame k is
    // saved level k, with the four methods tiled 2x2, and each tile is drawn
    // onto its own canvas so the grid keeps its layout on every screen size.
    // Playback seeks the paused video one level at a time instead of calling
    // play(), so it never depends on autoplay rules, can sweep in both
    // directions, and waits for each level to appear rather than skipping it.
    const SCALE_VIDEO = {fps:7.5, tile:384, gap:16, stepMs:133, holdMs:900};
    const scaleKeys = ['diffusionsat','noaug','ours','reference'];
    const scaleRange = $('#gsd-range'), scaleChoices = $('#scale-choices'), scalePlayback = $('#scale-playback');
    const scaleGrid = $('#scale-grid'), scaleVideo = $('#scale-video');
    const scaleCanvases = scaleKeys.map(key => $(`#scale-${key}`));
    const scaleMin = Number(scaleRange.min), scaleMax = Number(scaleRange.max), scaleThumbRadius = 14;
    const formatGsd = value => Number(value.toFixed(2)).toString();
    let selectedScale = data.scales[0];
    const lastLevel = () => selectedScale.samples.length-1;
    let scalePlaying = !reducedMotion.matches, scaleNear = false, scaleVisible = false, scaleLoaded = false;
    let scaleHovered = false, scaleTouching = false, scaleFrame = null, scaleLastTime = null;
    // Start at 9 m and sweep towards 0.8 m (reduced motion: hold at 0.8 m).
    let scaleTarget = scalePlaying ? 0 : lastLevel(), scaleShown = -1;
    let scaleDirection = scalePlaying ? 1 : -1, scaleHold = SCALE_VIDEO.holdMs, scaleProgress = 0;
    const levelToPosition = level => scaleMin+level/lastLevel()*(scaleMax-scaleMin);
    const positionToLevel = position => Math.round((position-scaleMin)/(scaleMax-scaleMin)*lastLevel());
    const levelToTime = level => (level+0.5)/SCALE_VIDEO.fps;
    const timeToLevel = time => Math.round(time*SCALE_VIDEO.fps-0.5);

    function drawScale() {
      const step = SCALE_VIDEO.tile+SCALE_VIDEO.gap;
      scaleCanvases.forEach((canvas,index) => {
        const context = canvas.getContext('2d');
        context.imageSmoothingQuality = 'high';
        context.drawImage(scaleVideo,(index%2)*step,Math.floor(index/2)*step,SCALE_VIDEO.tile,SCALE_VIDEO.tile,0,0,canvas.width,canvas.height);
      });
      scaleGrid.dataset.ready = 'true';
    }
    function showLevel(level) {
      scaleShown = level;
      const scale = selectedScale, sample = scale.samples[level], label = formatGsd(sample.gsd);
      $('#scale-value').textContent = `${label} m / px`;
      $('#scale-factor').textContent = `${(scale.source_gsd_m/sample.gsd).toFixed(1).replace(/\.0$/,'')}× SR`;
      scaleRange.setAttribute('aria-valuetext',`${label} meters per pixel`);
      scaleGrid.dataset.gsd = String(sample.gsd);
      scaleKeys.forEach((key,index) => scaleCanvases[index].setAttribute('aria-label',`${names[key]} at ${label} m per pixel: ${scale.title}`));
      $$('.scale-ticks span').forEach(tick => tick.classList.toggle('is-active',Number(tick.dataset.sampleIndex) === level));
      $('#scale-status').textContent = `Showing ${scale.title} at ${label} meters per pixel.`;
    }
    function placeTicks() {
      const samples = selectedScale.samples;
      $$('.scale-ticks span').forEach(tick => {
        const landmark = parseFloat(tick.textContent);
        const index = samples.reduce((best,candidate,i) => Math.abs(candidate.gsd-landmark) < Math.abs(samples[best].gsd-landmark) ? i : best,0);
        tick.style.left = `${index/(samples.length-1)*100}%`;
        tick.dataset.sampleIndex = String(index);
      });
    }
    // Request a level; a seek already in flight picks up the latest request.
    function requestLevel(level) {
      scaleTarget = level;
      if (scaleVideo.readyState >= 1 && !scaleVideo.seeking) scaleVideo.currentTime = levelToTime(level);
    }
    // iOS WebKit loads only the metadata of a video that has never played, so
    // seeks there never produce a frame to draw. Start muted inline playback
    // and pause it at once, which makes WebKit fetch and decode frames. If
    // play() is refused (for example in Low Power Mode), retry on the next
    // tap, which counts as a user gesture.
    let scaleGestureWait = false;
    function primeScaleVideo() {
      if (scaleVideo.readyState >= 2) return;
      const source = scaleVideo.currentSrc;
      const attempt = scaleVideo.play();
      if (!attempt) return;
      attempt.then(() => {
        scaleVideo.pause();
        if (scaleVideo.currentSrc === source) scaleVideo.currentTime = levelToTime(scaleTarget);
      },() => {
        if (scaleVideo.currentSrc === source) primeScaleOnGesture();
      });
    }
    function primeScaleOnGesture() {
      if (scaleGestureWait) return;
      scaleGestureWait = true;
      const retry = () => {
        if (!scaleGestureWait) return;
        scaleGestureWait = false;primeScaleVideo();
      };
      document.addEventListener('touchend',retry,{once:true,passive:true});
      document.addEventListener('click',retry,{once:true});
    }
    scaleVideo.addEventListener('loadedmetadata',() => {
      scaleVideo.currentTime = levelToTime(scaleTarget);
      primeScaleVideo();
    });
    // Once a frame is decoded, seek again so the canvases get drawn.
    scaleVideo.addEventListener('loadeddata',() => {
      if (!scaleVideo.seeking) scaleVideo.currentTime = levelToTime(scaleTarget);
    });
    scaleVideo.addEventListener('seeked',() => {
      if (scaleVideo.readyState < 2) return;  // no decoded frame yet: wait for 'loadeddata'
      const level = timeToLevel(scaleVideo.currentTime);
      if (level !== scaleTarget) {scaleVideo.currentTime = levelToTime(scaleTarget);return;}
      drawScale();showLevel(level);
      if (!scaleLoaded) {scaleLoaded = true;scaleGrid.removeAttribute('aria-busy');updateScalePlayback();}
    });
    scaleVideo.addEventListener('error',() => {
      scaleGrid.removeAttribute('aria-busy');
      $('#scale-status').textContent = 'The selected video could not load. Please try again.';
    });

    function animateScale(time) {
      const elapsed = scaleLastTime === null ? 0 : Math.min(time-scaleLastTime,64);
      scaleLastTime = time;
      if (scaleHold > 0) scaleHold = Math.max(0,scaleHold-elapsed);
      else {
        scaleProgress = Math.min(1,scaleProgress+elapsed/SCALE_VIDEO.stepMs);
        // Advance only once the requested level is on screen.
        if (scaleProgress === 1 && scaleShown === scaleTarget && !scaleVideo.seeking) {
          const next = scaleTarget+scaleDirection;
          scaleProgress = 0;requestLevel(next);
          if (next === 0 || next === lastLevel()) {scaleDirection = -scaleDirection;scaleHold = SCALE_VIDEO.holdMs;}
        }
      }
      const glide = scaleHold > 0 ? 0 : scaleDirection*scaleProgress;
      scaleRange.value = String(levelToPosition(scaleTarget+glide));
      scaleFrame = requestAnimationFrame(animateScale);
    }

    function loadScale(scale) {
      selectedScale = scale;scaleLoaded = false;
      scaleGrid.dataset.scene = scale.id;scaleGrid.setAttribute('aria-busy','true');
      const input = $('#scale-input');
      input.src = scale.input;input.alt = `Sentinel-2 input at ${scale.source_gsd_m} m per pixel: ${scale.title}`;
      $$('#scale-choices button').forEach(button => button.setAttribute('aria-pressed',String(button.dataset.scale === scale.id)));
      placeTicks();
      scaleRange.value = String(levelToPosition(scaleTarget));
      scaleVideo.src = `static/videos/scale-${scale.id}.mp4`;
      updateScalePlayback();
    }
    data.scales.forEach((scale,index) => {
      const button = document.createElement('button');
      button.type = 'button';button.dataset.scale = scale.id;
      button.setAttribute('aria-label',`Show example ${index+1}: ${scale.title}`);
      button.setAttribute('aria-controls','scale-grid');
      button.setAttribute('aria-pressed',String(index === 0));
      const thumbnail = document.createElement('img');
      thumbnail.src = scale.samples.at(-1).images.ours;
      thumbnail.width = 72;thumbnail.height = 72;thumbnail.alt = '';thumbnail.loading = 'lazy';
      button.append(thumbnail);scaleChoices.append(button);
      button.addEventListener('click',() => {if (scale !== selectedScale) loadScale(scale);});
    });

    function scrubTo(position) {
      scaleRange.value = String(position);
      const level = positionToLevel(position);
      if (level === 0) scaleDirection = 1;
      else if (level === lastLevel()) scaleDirection = -1;
      scaleProgress = 0;scaleHold = SCALE_VIDEO.holdMs;
      requestLevel(level);
    }
    scaleRange.addEventListener('input',() => scrubTo(Number(scaleRange.value)));
    function hoverScale(event) {
      if (event.pointerType !== 'mouse') return;
      const bounds = scaleRange.getBoundingClientRect();
      const fraction = Math.max(0,Math.min(1,(event.clientX-bounds.left-scaleThumbRadius)/(bounds.width-2*scaleThumbRadius)));
      scrubTo(scaleMin+fraction*(scaleMax-scaleMin));
    }
    scaleRange.addEventListener('pointerenter',event => {
      if (event.pointerType === 'mouse') {scaleHovered = true;updateScalePlayback();}
      hoverScale(event);
    });
    scaleRange.addEventListener('pointermove',hoverScale);
    scaleRange.addEventListener('pointerleave',event => {
      if (event.pointerType === 'mouse') {scaleHovered = false;updateScalePlayback();}
    });
    scaleRange.addEventListener('pointerdown',() => {scaleTouching = true;updateScalePlayback();});
    function releaseScalePointer() {if (scaleTouching) {scaleTouching = false;updateScalePlayback();}}
    window.addEventListener('pointerup',releaseScalePointer);
    window.addEventListener('pointercancel',releaseScalePointer);

    function updateScalePlayback() {
      const active = scalePlaying && scaleLoaded && scaleVisible && !document.hidden && !scaleHovered && !scaleTouching;
      scalePlayback.dataset.playing = String(scalePlaying);
      scalePlayback.querySelector('span').textContent = scalePlaying ? 'Pause' : 'Play';
      scalePlayback.setAttribute('aria-label',`${scalePlaying ? 'Pause' : 'Play'} automatic GSD playback`);
      $('#scale-status').setAttribute('aria-live',scalePlaying ? 'off' : 'polite');
      scaleGrid.dataset.autoplay = String(active);
      if (active && scaleFrame === null) {scaleLastTime = null;scaleFrame = requestAnimationFrame(animateScale);}
      else if (!active && scaleFrame !== null) {cancelAnimationFrame(scaleFrame);scaleFrame = null;}
    }
    scalePlayback.addEventListener('click',() => {scalePlaying = !scalePlaying;updateScalePlayback();});
    placeTicks();
    new IntersectionObserver(([entry]) => {scaleVisible = entry.isIntersecting;updateScalePlayback();},{threshold:0.15}).observe($('.scale-explorer'));
    // Fetch the first video only when the section approaches the viewport.
    new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && !scaleNear) {scaleNear = true;scaleVideo.preload = 'auto';loadScale(selectedScale);}
    },{rootMargin:'400px 0px'}).observe($('.scale-explorer'));
    document.addEventListener('visibilitychange',updateScalePlayback);
    updateScalePlayback();
  }

  // Exact values transcribed from Table 1 of the supplied final PDF.
  // Columns: PSNR, ERGAS, SSIM, LPIPS, CLIP, DreamSim, FID, CMMD.
  const metrics = {
    'fmow-high': {caption:'fMoW-Sentinel · 25.6–29.5× · regions up to 200 m',ratio:'25.6',rows:[
      ['Bicubic',6.9415,4.4266,0.0086,1.0126,0.5494,0.8682,717.0250,7.5992],
      ['ESRGAN',12.0294,2.7832,0.1757,0.6654,0.7019,0.5911,170.3564,3.8604],
      ['StableSR',11.8650,3.0041,0.1657,0.6488,0.7828,0.4520,40.8853,0.7526],
      ['DiffusionSat',10.6461,3.4513,0.1592,0.6701,0.7582,0.4638,35.4408,0.6269],
      ['Ours (1-step)',11.9781,2.5925,0.3175,0.9305,0.5652,0.7106,339.9868,5.6159],
      ['Ours',11.1057,3.1860,0.1639,0.5875,0.8423,0.3147,10.7175,0.1258]
    ]},
    'fmow-all': {caption:'fMoW-Sentinel · 5.12–29.5× · regions up to 1,000 m',ratio:'5.12',rows:[
      ['Bicubic',7.1287,22.2646,0.0050,1.0123,0.5143,0.8809,707.9725,7.7194],
      ['ESRGAN',11.4414,15.1059,0.1044,0.6054,0.7618,0.5396,148.8854,3.3273],
      ['StableSR',12.2518,14.4590,0.1377,0.5839,0.8239,0.3460,40.1343,0.5000],
      ['DiffusionSat',10.7022,17.1983,0.1198,0.6140,0.8169,0.3537,18.5558,0.4143],
      ['Ours (1-step)',13.1068,12.1513,0.2479,0.8174,0.6613,0.4655,134.5105,1.1986],
      ['Ours',11.6570,15.1559,0.1370,0.5215,0.8806,0.2279,7.8294,0.1609]
    ]},
    worldstrat: {caption:'WorldStrat · 4× · Sentinel-2 → SPOT 6/7',ratio:'4',rows:[
      ['Bicubic',26.5144,49.4994,0.6939,0.4600,0.8153,0.3018,147.3418,1.0935],
      ['ESRGAN',30.6816,13.3665,0.7261,0.1791,0.9338,0.1463,60.6717,0.4234],
      ['StableSR',17.8347,83.4557,0.3745,0.4400,0.8523,0.2712,121.5909,0.2331],
      ['DiffFuSR',25.8829,50.7542,0.6640,0.2892,0.8731,0.2335,99.4196,0.4404],
      ['Ours (1-step)',30.7708,12.4286,0.7318,0.2543,0.9052,0.1853,78.2471,0.4803],
      ['Ours',29.8346,14.6444,0.6936,0.2277,0.9212,0.1585,64.2672,0.1523]
    ]},
    geosr: {caption:'GeoSR-Bench · 16× · mean across five task-specific datasets',ratio:'16',rows:[
      ['Bicubic',11.8783,3.6478,0.3087,0.9735,0.6797,0.4643,286.5953,2.7336],
      ['ESRGAN',16.0623,2.2022,0.3221,0.6392,0.8379,0.3273,189.5050,2.4286],
      ['ATD',20.7541,1.4207,0.4225,0.8756,0.7809,0.3170,235.4877,2.1820],
      ['RGT',20.9458,1.3861,0.4288,0.8538,0.7707,0.3228,227.2948,2.1142],
      ['CFAT',20.7267,1.4334,0.4229,0.8853,0.7643,0.3366,241.8439,2.3193],
      ['CAMixer',20.6724,1.4320,0.4233,0.8721,0.7783,0.3326,243.6994,2.2454],
      ['SRNO',20.6899,1.4381,0.4228,0.8583,0.7498,0.3539,243.6044,2.5021],
      ['BiDiff',13.7191,3.1274,0.3436,0.6627,0.7429,0.4639,263.0994,3.1992],
      ['UPSR',19.0485,1.6233,0.3927,0.6227,0.7842,0.3246,227.2094,2.3461],
      ['SeD',19.5882,1.5964,0.3741,0.5487,0.8461,0.2745,178.3590,2.2477],
      ['Ours (1-step)',18.6677,1.6868,0.4115,0.8239,0.8046,0.2728,171.8096,1.8654],
      ['Ours',18.3613,1.7746,0.3532,0.5348,0.9374,0.1552,92.6667,0.2122]
    ]}
  };
  function renderMetrics(key) {
    const group = metrics[key];
    const directions = [1,-1,1,-1,1,-1,-1,-1];
    const ranks = directions.map((direction,index) => [...new Set(group.rows.map(row => row[index+1]))].sort((a,b) => (b-a)*direction));
    $('#metrics-caption').textContent = group.caption;
    $('#metrics-body').replaceChildren(...group.rows.map(row => {
      const tr = document.createElement('tr');
      if (row[0].startsWith('Ours')) tr.classList.add('ours-row');
      if (row[0] === 'Ours (1-step)') tr.classList.add('ours-start');
      const heading = document.createElement('th');heading.scope = 'row';heading.textContent = row[0];tr.append(heading);
      row.slice(1).forEach((value,index) => {
        const td = document.createElement('td');td.textContent = value.toFixed(4);
        const rank = ranks[index].indexOf(value)+1;
        if (rank <= 3) {td.className = `rank-${rank}`;td.setAttribute('aria-label',`${value.toFixed(4)}, ${['best','second best','third best'][rank-1]}`);}
        tr.append(td);
      });return tr;
    }));
    $('#metrics-note').textContent = `ERGAS is computed with a ratio of ${group.ratio}, as in the paper. Ours uses 50 Euler steps; Ours (1-step) is the same flow model sampled with a single step.`;
    $$('[data-metrics]').forEach(button => button.setAttribute('aria-pressed',String(button.dataset.metrics === key)));
  }
  $$('[data-metrics]').forEach(button => button.addEventListener('click',() => renderMetrics(button.dataset.metrics)));
  renderMetrics('fmow-high');

  $('#copy-citation').addEventListener('click', async () => {
    const text = $('#bibtex').textContent;
    try {
      if (navigator.clipboard && window.isSecureContext) await navigator.clipboard.writeText(text);
      else {
        const area = document.createElement('textarea');area.value = text;area.style.position = 'fixed';area.style.opacity = '0';document.body.append(area);area.select();
        const copied = document.execCommand('copy');area.remove();if (!copied) throw new Error('Copy unavailable');
      }
      $('#copy-citation').textContent = 'Copied!';$('#copy-status').textContent = 'BibTeX copied to clipboard.';
      setTimeout(() => {$('#copy-citation').textContent = 'Copy BibTeX';},2000);
    } catch(error) {
      const selection = window.getSelection();const range = document.createRange();range.selectNodeContents($('#bibtex'));selection.removeAllRanges();selection.addRange(range);
      $('#copy-status').textContent = 'Citation selected. Use your browser’s Copy command.';
    }
  });

  // Local PDF links open in a full-page viewer, as on SplatSuRe. Phones and
  // tablets keep their native PDF handling, since embedded PDFs do not render there.
  const pdfDialog = $('#pdf-dialog'), pdfFrame = $('#pdf-frame');
  const touchDevice = () => navigator.maxTouchPoints > 0 && /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
  document.addEventListener('click',(event) => {
    const link = event.target.closest('a[href$=".pdf"]');
    if (!link || link.closest('#pdf-dialog') || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (link.origin !== location.origin || touchDevice() || typeof pdfDialog.showModal !== 'function') return;
    event.preventDefault();
    $('#pdf-title').textContent = link.dataset.title || link.getAttribute('title') || link.textContent.trim() || 'PDF';
    $('#pdf-download').href = $('#pdf-new-tab').href = link.href;
    pdfFrame.src = link.href;
    document.documentElement.classList.add('pdf-open');
    pdfDialog.showModal();
  });
  $('#pdf-close').addEventListener('click',() => pdfDialog.close());
  pdfDialog.addEventListener('close',() => {document.documentElement.classList.remove('pdf-open');pdfFrame.removeAttribute('src');});

  $$('.caption-toggle').forEach(btn=>{
    const rest=document.getElementById(btn.getAttribute('aria-controls'));
    if(!rest) return;
    const set=open=>{rest.hidden=!open;btn.setAttribute('aria-expanded',String(open));btn.textContent=open?'less':'more';};
    set(false);
    btn.addEventListener('click',()=>set(rest.hidden));
  });
  const siteHeader = $('.site-header');
  if (siteHeader) {
    const navLinks = $$('.site-links a');
    const targets = navLinks.map(link => document.getElementById(link.hash.slice(1))).filter(Boolean);
    let ticking = false;
    const updateNav = () => {
      ticking = false;
      siteHeader.classList.toggle('is-scrolled', window.scrollY > $('.publication').offsetHeight * 0.6);
      const line = siteHeader.offsetHeight + window.innerHeight * 0.25;
      let current = null;
      targets.forEach(target => { if (target.getBoundingClientRect().top <= line) current = target; });
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2) current = targets[targets.length - 1];
      navLinks.forEach(link => {
        const active = current && link.hash === '#' + current.id;
        if (active) link.setAttribute('aria-current', 'true'); else link.removeAttribute('aria-current');
        if (active && link.parentElement.scrollWidth > link.parentElement.clientWidth) {
          const box = link.parentElement;
          const left = link.offsetLeft - (box.clientWidth - link.offsetWidth) / 2;
          if (Math.abs(box.scrollLeft - left) > 4) box.scrollTo({left, behavior: reducedMotion.matches ? 'auto' : 'smooth'});
        }
      });
    };
    window.addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(updateNav); } }, {passive: true});
    window.addEventListener('resize', updateNav);
    updateNav();
  }
  const dialog = $('#figure-dialog');
  $$('[data-lightbox]').forEach(link => link.addEventListener('click',(event) => {
    if (typeof dialog.showModal !== 'function') return;
    event.preventDefault();$('#dialog-image').src = link.href;$('#dialog-image').alt = link.querySelector('img').alt;
    $('#dialog-caption').textContent = link.dataset.caption;$('#dialog-original').href = link.href;dialog.showModal();
  }));
  $('#close-figure').addEventListener('click',() => dialog.close());
  dialog.addEventListener('click',(event) => {if (event.target === dialog) {const r=dialog.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)dialog.close();}});
})();
