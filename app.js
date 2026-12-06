(() => {
  'use strict';

  const DATA_URL = './fiszki.json';
  const STORAGE_KEY = 'geriatria_fiszki_state_v1';

  const state = {
    allCards: [],
    categories: [],
    filteredCards: [],
    currentIndex: 0,
    isFlipped: false,
    isShuffled: false,
    viewMode: 'study', // 'study' | 'list'
    filter: 'all', // 'all' | 'review' | 'flagged' | 'unseen' | 'known' | 'priority'
    category: 'all',
    search: '',
    progress: {}, // { [cardId]: { status?: 'known'|'review', flagged?: boolean } }
    prefs: {
      theme: 'light',
      autoAdvance: true,
    },
  };

  // DOM Elements
  const el = {
    appTitle: document.getElementById('appTitle'),
    statsSummary: document.getElementById('statsSummary'),
    progressKnown: document.getElementById('progressKnown'),
    progressReview: document.getElementById('progressReview'),

    viewModeBtn: document.getElementById('viewModeBtn'),
    viewModeIconList: document.getElementById('viewModeIconList'),
    viewModeIconCard: document.getElementById('viewModeIconCard'),
    themeBtn: document.getElementById('themeBtn'),
    themeIconDark: document.getElementById('themeIconDark'),
    themeIconLight: document.getElementById('themeIconLight'),
    settingsBtn: document.getElementById('settingsBtn'),

    filterPills: document.getElementById('filterPills'),
    countAll: document.getElementById('countAll'),
    countReview: document.getElementById('countReview'),
    countFlagged: document.getElementById('countFlagged'),
    countUnseen: document.getElementById('countUnseen'),
    countKnown: document.getElementById('countKnown'),
    countPriority: document.getElementById('countPriority'),

    categorySelect: document.getElementById('categorySelect'),
    searchInput: document.getElementById('searchInput'),
    shuffleBtn: document.getElementById('shuffleBtn'),

    stateBox: document.getElementById('stateBox'),
    stateSpinner: document.getElementById('stateSpinner'),
    stateTitle: document.getElementById('stateTitle'),
    stateMessage: document.getElementById('stateMessage'),
    stateActionBtn: document.getElementById('stateActionBtn'),

    studyView: document.getElementById('studyView'),
    listView: document.getElementById('listView'),
    listContainer: document.getElementById('listContainer'),

    cardCounter: document.getElementById('cardCounter'),
    flagQuickBtn: document.getElementById('flagQuickBtn'),
    flagQuickLabel: document.getElementById('flagQuickLabel'),

    cardStage: document.getElementById('cardStage'),
    flashcard: document.getElementById('flashcard'),
    frontCategory: document.getElementById('frontCategory'),
    frontPriority: document.getElementById('frontPriority'),
    frontStatus: document.getElementById('frontStatus'),
    frontPage: document.getElementById('frontPage'),
    frontSubcategory: document.getElementById('frontSubcategory'),
    frontText: document.getElementById('frontText'),
    frontTags: document.getElementById('frontTags'),

    backCategory: document.getElementById('backCategory'),
    backPage: document.getElementById('backPage'),
    backScrollArea: document.getElementById('backScrollArea'),
    backQuestionPreview: document.getElementById('backQuestionPreview'),
    backText: document.getElementById('backText'),
    backTags: document.getElementById('backTags'),

    prevBtn: document.getElementById('prevBtn'),
    flipBtn: document.getElementById('flipBtn'),
    nextBtn: document.getElementById('nextBtn'),
    reviewBtn: document.getElementById('reviewBtn'),
    knownBtn: document.getElementById('knownBtn'),

    settingsModal: document.getElementById('settingsModal'),
    modalBackdrop: document.getElementById('modalBackdrop'),
    closeModalBtn: document.getElementById('closeModalBtn'),
    modalTotal: document.getElementById('modalTotal'),
    modalKnown: document.getElementById('modalKnown'),
    modalReview: document.getElementById('modalReview'),
    modalFlagged: document.getElementById('modalFlagged'),
    autoAdvanceToggle: document.getElementById('autoAdvanceToggle'),
    exportProgressBtn: document.getElementById('exportProgressBtn'),
    importProgressInput: document.getElementById('importProgressInput'),
    clearFlagsBtn: document.getElementById('clearFlagsBtn'),
    resetProgressBtn: document.getElementById('resetProgressBtn'),

    toast: document.getElementById('toast'),
  };

  let toastTimer = null;
  function showToast(msg) {
    el.toast.textContent = msg;
    el.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.toast.classList.remove('show'), 2100);
  }

  // Persistence
  function loadLocalState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
          state.prefs.theme = 'dark';
        }
        return;
      }
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        if (parsed.progress && typeof parsed.progress === 'object') {
          state.progress = parsed.progress;
        }
        if (parsed.prefs && typeof parsed.prefs === 'object') {
          state.prefs = { ...state.prefs, ...parsed.prefs };
        }
      }
    } catch (err) {
      console.warn('Nie udało się odczytać localStorage:', err);
    }
  }

  function saveLocalState() {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          progress: state.progress,
          prefs: state.prefs,
        })
      );
    } catch (err) {
      console.warn('Nie udało się zapisać localStorage:', err);
    }
  }

  function getCardProgress(cardId) {
    return state.progress[String(cardId)] || {};
  }

  function setCardProgress(cardId, patch) {
    const key = String(cardId);
    const next = { ...(state.progress[key] || {}), ...patch };
    if (!next.status) delete next.status;
    if (!next.flagged) delete next.flagged;
    if (Object.keys(next).length === 0) {
      delete state.progress[key];
    } else {
      next.updatedAt = Date.now();
      state.progress[key] = next;
    }
    saveLocalState();
  }

  // Theme
  function applyTheme() {
    const isDark = state.prefs.theme === 'dark';
    document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
    el.themeIconDark.classList.toggle('hidden', isDark);
    el.themeIconLight.classList.toggle('hidden', !isDark);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', isDark ? '#0b1120' : '#0f766e');
    }
  }

  // Normalize cards from JSON (supports future manual edits cleanly)
  function normalizeData(raw) {
    const rawCards = Array.isArray(raw) ? raw : Array.isArray(raw?.flashcards) ? raw.flashcards : [];
    const seenCats = new Set();
    const categories = [];

    if (Array.isArray(raw?.categories)) {
      raw.categories.forEach((c) => {
        if (typeof c === 'string' && c.trim() && !seenCats.has(c.trim())) {
          seenCats.add(c.trim());
          categories.push(c.trim());
        }
      });
    }

    const cards = rawCards.map((c, idx) => {
      const cat = (c.category || 'Inne').trim();
      if (!seenCats.has(cat)) {
        seenCats.add(cat);
        categories.push(cat);
      }
      const highPriority = Boolean(c.high_priority) || String(c.priority || '').toLowerCase() === 'high';
      return {
        id: c.id != null ? c.id : idx + 1,
        category: cat,
        subcategory: c.subcategory ? String(c.subcategory).trim() : '',
        front: String(c.front || '').trim(),
        back: String(c.back || '').trim(),
        high_priority: highPriority,
        page: c.page != null ? c.page : null,
        source: c.source ? String(c.source) : '',
        tags: Array.isArray(c.tags) ? c.tags.map(String) : [],
      };
    });

    return {
      title: raw?.title || 'Geriatria — Fiszki',
      categories,
      cards,
    };
  }

  async function loadFlashcards() {
    showStateBox('Ładowanie fiszek…', 'Pobieranie pliku fiszki.json', true, null);
    try {
      const res = await fetch(DATA_URL, { cache: 'no-cache' });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const raw = await res.json();
      const normalized = normalizeData(raw);

      state.allCards = normalized.cards;
      state.categories = normalized.categories;
      el.appTitle.textContent = normalized.title;
      document.title = normalized.title;

      populateCategories();
      applyFilters(false);
    } catch (err) {
      console.error('Błąd pobierania fiszki.json:', err);
      showStateBox(
        'Nie udało się załadować fiszek',
        'Sprawdź połączenie lub uruchom aplikację przez serwer HTTP / GitHub Pages.',
        false,
        { label: 'Spróbuj ponownie', onClick: loadFlashcards }
      );
    }
  }

  function showStateBox(title, message, showSpinner, action) {
    el.studyView.classList.add('hidden');
    el.listView.classList.add('hidden');
    el.stateBox.classList.remove('hidden');
    el.stateSpinner.classList.toggle('hidden', !showSpinner);
    el.stateTitle.textContent = title;
    el.stateMessage.textContent = message;

    if (action) {
      el.stateActionBtn.textContent = action.label;
      el.stateActionBtn.onclick = action.onClick;
      el.stateActionBtn.classList.remove('hidden');
    } else {
      el.stateActionBtn.classList.add('hidden');
      el.stateActionBtn.onclick = null;
    }
  }

  function populateCategories() {
    const counts = {};
    state.allCards.forEach((c) => {
      counts[c.category] = (counts[c.category] || 0) + 1;
    });

    el.categorySelect.innerHTML = '';
    const allOpt = document.createElement('option');
    allOpt.value = 'all';
    allOpt.textContent = `Wszystkie działy (${state.allCards.length})`;
    el.categorySelect.appendChild(allOpt);

    state.categories.forEach((cat) => {
      const opt = document.createElement('option');
      opt.value = cat;
      opt.textContent = `${cat} (${counts[cat] || 0})`;
      el.categorySelect.appendChild(opt);
    });
  }

  function matchesCategoryAndSearch(card) {
    if (state.category !== 'all' && card.category !== state.category) {
      return false;
    }
    if (state.search) {
      const q = state.search.toLowerCase();
      const hay = [
        card.front,
        card.back,
        card.category,
        card.subcategory,
        ...(card.tags || []),
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  }

  function matchesStatusFilter(card, filterName) {
    const p = getCardProgress(card.id);
    switch (filterName) {
      case 'review':
        return p.status === 'review';
      case 'known':
        return p.status === 'known';
      case 'unseen':
        return !p.status;
      case 'flagged':
        return Boolean(p.flagged);
      case 'priority':
        return Boolean(card.high_priority);
      case 'all':
      default:
        return true;
    }
  }

  function shuffleArray(arr) {
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function updateCountersAndProgress() {
    const total = state.allCards.length;
    let totalKnown = 0;
    let totalReview = 0;
    let totalFlagged = 0;

    state.allCards.forEach((c) => {
      const p = getCardProgress(c.id);
      if (p.status === 'known') totalKnown++;
      if (p.status === 'review') totalReview++;
      if (p.flagged) totalFlagged++;
    });

    const pctKnown = total ? Math.round((totalKnown / total) * 100) : 0;
    const pctReview = total ? Math.round((totalReview / total) * 100) : 0;
    el.progressKnown.style.width = `${pctKnown}%`;
    el.progressReview.style.width = `${pctReview}%`;
    el.statsSummary.textContent = `${totalKnown}/${total} opanowane (${pctKnown}%) • ${totalReview} do powtórki • ${totalFlagged} 🚩`;

    // Modal stats
    el.modalTotal.textContent = total;
    el.modalKnown.textContent = totalKnown;
    el.modalReview.textContent = totalReview;
    el.modalFlagged.textContent = totalFlagged;

    // Pill counts scoped to current category & search
    const scoped = state.allCards.filter(matchesCategoryAndSearch);
    el.countAll.textContent = scoped.length;
    el.countReview.textContent = scoped.filter((c) => matchesStatusFilter(c, 'review')).length;
    el.countFlagged.textContent = scoped.filter((c) => matchesStatusFilter(c, 'flagged')).length;
    el.countUnseen.textContent = scoped.filter((c) => matchesStatusFilter(c, 'unseen')).length;
    el.countKnown.textContent = scoped.filter((c) => matchesStatusFilter(c, 'known')).length;
    el.countPriority.textContent = scoped.filter((c) => matchesStatusFilter(c, 'priority')).length;
  }

  function applyFilters(preserveCurrentCard = false) {
    const currentCardId =
      preserveCurrentCard && state.filteredCards[state.currentIndex]
        ? state.filteredCards[state.currentIndex].id
        : null;

    let nextList = state.allCards.filter(
      (c) => matchesCategoryAndSearch(c) && matchesStatusFilter(c, state.filter)
    );

    if (state.isShuffled) {
      nextList = shuffleArray(nextList);
    }

    state.filteredCards = nextList;
    if (currentCardId != null) {
      const foundIdx = state.filteredCards.findIndex((c) => c.id === currentCardId);
      if (foundIdx >= 0) {
        state.currentIndex = foundIdx;
      } else {
        state.currentIndex = Math.min(state.currentIndex, Math.max(0, state.filteredCards.length - 1));
      }
    } else {
      state.currentIndex = 0;
    }

    state.isFlipped = false;
    updateCountersAndProgress();
    render();
  }

  function render() {
    if (state.filteredCards.length === 0) {
      showStateBox(
        'Brak fiszek dla wybranych filtrów',
        'Zmień filtr statusu, dział lub wyczyść wyszukiwanie.',
        false,
        {
          label: 'Pokaż wszystkie fiszki',
          onClick: () => {
            state.filter = 'all';
            state.category = 'all';
            state.search = '';
            el.categorySelect.value = 'all';
            el.searchInput.value = '';
            updateActivePill();
            applyFilters(false);
          },
        }
      );
      return;
    }

    el.stateBox.classList.add('hidden');
    if (state.viewMode === 'study') {
      el.listView.classList.add('hidden');
      el.studyView.classList.remove('hidden');
      renderCurrentCard();
    } else {
      el.studyView.classList.add('hidden');
      el.listView.classList.remove('hidden');
      renderListView();
    }
  }

  function renderTags(container, tags) {
    container.innerHTML = '';
    if (!tags || tags.length === 0) return;
    tags.forEach((t) => {
      const span = document.createElement('span');
      span.className = 'tag';
      span.textContent = `#${t}`;
      container.appendChild(span);
    });
  }

  function renderCurrentCard() {
    const card = state.filteredCards[state.currentIndex];
    if (!card) return;
    const p = getCardProgress(card.id);

    el.cardCounter.textContent = `${state.currentIndex + 1} / ${state.filteredCards.length}`;

    // Flag button
    const isFlagged = Boolean(p.flagged);
    el.flagQuickBtn.classList.toggle('flagged', isFlagged);
    el.flagQuickBtn.setAttribute('aria-pressed', String(isFlagged));
    el.flagQuickLabel.textContent = isFlagged ? 'Oflagowana' : 'Oflaguj';

    // Flip state
    el.flashcard.classList.toggle('is-flipped', state.isFlipped);
    if (el.backScrollArea) el.backScrollArea.scrollTop = 0;

    // Front
    el.frontCategory.textContent = card.category;
    el.frontPriority.classList.toggle('hidden', !card.high_priority);

    if (p.status === 'known') {
      el.frontStatus.textContent = '✓ Umiem';
      el.frontStatus.className = 'badge badge-status known';
    } else if (p.status === 'review') {
      el.frontStatus.textContent = '↻ Do powtórki';
      el.frontStatus.className = 'badge badge-status review';
    } else {
      el.frontStatus.className = 'badge badge-status hidden';
    }

    const pageText = card.page != null ? `str. ${card.page}` : '';
    el.frontPage.textContent = pageText;
    el.backPage.textContent = pageText;

    if (card.subcategory) {
      el.frontSubcategory.textContent = card.subcategory;
      el.frontSubcategory.classList.remove('hidden');
    } else {
      el.frontSubcategory.classList.add('hidden');
    }

    el.frontText.textContent = card.front;
    renderTags(el.frontTags, card.tags);

    // Back
    el.backCategory.textContent = card.category;
    el.backQuestionPreview.textContent = card.front;
    el.backText.textContent = card.back;
    renderTags(el.backTags, card.tags);

    // Grade buttons highlight
    el.reviewBtn.classList.toggle('active-grade', p.status === 'review');
    el.knownBtn.classList.toggle('active-grade', p.status === 'known');
  }

  function renderListView() {
    el.listContainer.innerHTML = '';
    const frag = document.createDocumentFragment();

    state.filteredCards.forEach((card, idx) => {
      const p = getCardProgress(card.id);
      const item = document.createElement('article');
      item.className = 'list-item';

      const top = document.createElement('div');
      top.className = 'list-item-top';

      const badges = document.createElement('div');
      badges.className = 'card-badges';

      const catBadge = document.createElement('span');
      catBadge.className = 'badge badge-category';
      catBadge.textContent = card.category;
      badges.appendChild(catBadge);

      if (card.high_priority) {
        const prio = document.createElement('span');
        prio.className = 'badge badge-priority';
        prio.textContent = '★';
        badges.appendChild(prio);
      }

      const pageSpan = document.createElement('span');
      pageSpan.className = 'card-page';
      pageSpan.textContent = card.page != null ? `str. ${card.page}` : `#${card.id}`;

      top.appendChild(badges);
      top.appendChild(pageSpan);

      const q = document.createElement('div');
      q.className = 'list-item-q';
      q.textContent = card.front;

      const a = document.createElement('div');
      a.className = 'list-item-a hidden';
      a.textContent = card.back;

      q.addEventListener('click', () => {
        a.classList.toggle('hidden');
      });

      const actions = document.createElement('div');
      actions.className = 'list-item-actions';

      const btnReview = document.createElement('button');
      btnReview.type = 'button';
      btnReview.className = `mini-btn ${p.status === 'review' ? 'active-review' : ''}`;
      btnReview.textContent = '↻ Do powtórki';
      btnReview.addEventListener('click', () => {
        const nextStatus = getCardProgress(card.id).status === 'review' ? undefined : 'review';
        setCardProgress(card.id, { status: nextStatus });
        applyFilters(true);
      });

      const btnKnown = document.createElement('button');
      btnKnown.type = 'button';
      btnKnown.className = `mini-btn ${p.status === 'known' ? 'active-known' : ''}`;
      btnKnown.textContent = '✓ Umiem';
      btnKnown.addEventListener('click', () => {
        const nextStatus = getCardProgress(card.id).status === 'known' ? undefined : 'known';
        setCardProgress(card.id, { status: nextStatus });
        applyFilters(true);
      });

      const btnFlag = document.createElement('button');
      btnFlag.type = 'button';
      btnFlag.className = `mini-btn ${p.flagged ? 'active-flag' : ''}`;
      btnFlag.textContent = p.flagged ? '🚩 Oflagowana' : '🏳 Flaga';
      btnFlag.addEventListener('click', () => {
        const nextFlag = !getCardProgress(card.id).flagged;
        setCardProgress(card.id, { flagged: nextFlag });
        applyFilters(true);
      });

      const btnJump = document.createElement('button');
      btnJump.type = 'button';
      btnJump.className = 'mini-btn study-jump';
      btnJump.textContent = 'Otwórz kartę →';
      btnJump.addEventListener('click', () => {
        state.currentIndex = idx;
        state.isFlipped = false;
        setViewMode('study');
      });

      actions.append(btnReview, btnKnown, btnFlag, btnJump);
      item.append(top, q, a, actions);
      frag.appendChild(item);
    });

    el.listContainer.appendChild(frag);
  }

  // Navigation & Actions
  function flipCard() {
    if (!state.filteredCards.length) return;
    state.isFlipped = !state.isFlipped;
    el.flashcard.classList.toggle('is-flipped', state.isFlipped);
  }

  function goToCard(delta) {
    const len = state.filteredCards.length;
    if (!len) return;
    state.currentIndex = (state.currentIndex + delta + len) % len;
    state.isFlipped = false;
    renderCurrentCard();
  }

  function gradeCurrentCard(status) {
    const card = state.filteredCards[state.currentIndex];
    if (!card) return;

    const current = getCardProgress(card.id);
    if (!state.prefs.autoAdvance && current.status === status) {
      setCardProgress(card.id, { status: undefined });
      showToast('Usunięto ocenę fiszki');
    } else {
      setCardProgress(card.id, { status });
      showToast(status === 'known' ? 'Oznaczono: Umiem ✓' : 'Dodano do powtórki ↻');
    }

    const filterExcludesAfterGrade =
      (state.filter === 'unseen') ||
      (state.filter === 'review' && status === 'known') ||
      (state.filter === 'known' && status === 'review');

    if (filterExcludesAfterGrade) {
      // Remove from current filtered view smoothly without losing index
      applyFilters(true);
      return;
    }

    updateCountersAndProgress();
    if (state.prefs.autoAdvance && state.filteredCards.length > 1) {
      goToCard(1);
    } else {
      renderCurrentCard();
    }
  }

  function toggleFlagCurrentCard() {
    const card = state.filteredCards[state.currentIndex];
    if (!card) return;
    const nextFlag = !getCardProgress(card.id).flagged;
    setCardProgress(card.id, { flagged: nextFlag });
    showToast(nextFlag ? 'Oflagowano fiszkę 🚩' : 'Usunięto flagę');

    if (state.filter === 'flagged' && !nextFlag) {
      applyFilters(true);
      return;
    }

    updateCountersAndProgress();
    renderCurrentCard();
  }

  function updateActivePill() {
    el.filterPills.querySelectorAll('.pill').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.filter === state.filter);
    });
  }

  function setViewMode(mode) {
    state.viewMode = mode;
    const isList = mode === 'list';
    el.viewModeBtn.classList.toggle('active', isList);
    el.viewModeIconList.classList.toggle('hidden', isList);
    el.viewModeIconCard.classList.toggle('hidden', !isList);
    render();
  }

  // Touch Swipe & Tap Handling
  function setupTouchGestures() {
    let startX = 0;
    let startY = 0;
    let startTime = 0;
    let tracking = false;

    el.cardStage.addEventListener(
      'touchstart',
      (e) => {
        if (e.touches.length !== 1) return;
        tracking = true;
        startX = e.touches[0].clientX;
        startY = e.touches[0].clientY;
        startTime = Date.now();
      },
      { passive: true }
    );

    el.cardStage.addEventListener(
      'touchend',
      (e) => {
        if (!tracking || e.changedTouches.length !== 1) return;
        tracking = false;
        const dx = e.changedTouches[0].clientX - startX;
        const dy = e.changedTouches[0].clientY - startY;
        const dt = Date.now() - startTime;

        // Horizontal swipe
        if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.4 && dt < 600) {
          const dirClass = dx < 0 ? 'swipe-left' : 'swipe-right';
          el.flashcard.classList.add(dirClass);
          setTimeout(() => {
            el.flashcard.classList.remove(dirClass);
            goToCard(dx < 0 ? 1 : -1);
          }, 130);
        }
      },
      { passive: true }
    );
  }

  // Event Listeners
  function bindEvents() {
    // Card click to flip (ignore text selection)
    el.flashcard.addEventListener('click', () => {
      const sel = window.getSelection ? window.getSelection().toString() : '';
      if (sel && sel.length > 0) return;
      flipCard();
    });

    el.flipBtn.addEventListener('click', flipCard);
    el.prevBtn.addEventListener('click', () => goToCard(-1));
    el.nextBtn.addEventListener('click', () => goToCard(1));
    el.reviewBtn.addEventListener('click', () => gradeCurrentCard('review'));
    el.knownBtn.addEventListener('click', () => gradeCurrentCard('known'));
    el.flagQuickBtn.addEventListener('click', toggleFlagCurrentCard);

    // Filter pills
    el.filterPills.addEventListener('click', (e) => {
      const btn = e.target.closest('.pill');
      if (!btn) return;
      state.filter = btn.dataset.filter;
      updateActivePill();
      applyFilters(false);
    });

    // Category select
    el.categorySelect.addEventListener('change', () => {
      state.category = el.categorySelect.value;
      applyFilters(false);
    });

    // Search
    let searchTimer = null;
    el.searchInput.addEventListener('input', () => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        state.search = el.searchInput.value.trim();
        applyFilters(false);
      }, 150);
    });

    // Shuffle
    el.shuffleBtn.addEventListener('click', () => {
      state.isShuffled = !state.isShuffled;
      el.shuffleBtn.classList.toggle('active', state.isShuffled);
      applyFilters(false);
      showToast(state.isShuffled ? 'Potasowano fiszki 🔀' : 'Przywrócono kolejność');
    });

    // View mode toggle
    el.viewModeBtn.addEventListener('click', () => {
      setViewMode(state.viewMode === 'study' ? 'list' : 'study');
    });

    // Theme toggle
    el.themeBtn.addEventListener('click', () => {
      state.prefs.theme = state.prefs.theme === 'dark' ? 'light' : 'dark';
      saveLocalState();
      applyTheme();
    });

    // Settings Modal
    const openModal = () => {
      updateCountersAndProgress();
      el.autoAdvanceToggle.checked = state.prefs.autoAdvance;
      el.settingsModal.classList.remove('hidden');
    };
    const closeModal = () => el.settingsModal.classList.add('hidden');

    el.settingsBtn.addEventListener('click', openModal);
    el.closeModalBtn.addEventListener('click', closeModal);
    el.modalBackdrop.addEventListener('click', closeModal);

    el.autoAdvanceToggle.addEventListener('change', () => {
      state.prefs.autoAdvance = el.autoAdvanceToggle.checked;
      saveLocalState();
    });

    // Export progress
    el.exportProgressBtn.addEventListener('click', () => {
      const payload = {
        exportedAt: new Date().toISOString(),
        progress: state.progress,
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `geriatria-postep-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('Wyeksportowano postęp');
    });

    // Import progress
    el.importProgressInput.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const data = JSON.parse(String(reader.result));
          if (data && data.progress && typeof data.progress === 'object') {
            state.progress = data.progress;
            saveLocalState();
            applyFilters(true);
            showToast('Zaimportowano postęp ✓');
          } else {
            showToast('Nieprawidłowy plik postępu');
          }
        } catch {
          showToast('Błąd odczytu pliku JSON');
        }
        el.importProgressInput.value = '';
      };
      reader.readAsText(file);
    });

    // Clear flags
    el.clearFlagsBtn.addEventListener('click', () => {
      if (!confirm('Czy na pewno usunąć wszystkie flagi?')) return;
      Object.keys(state.progress).forEach((k) => {
        if (state.progress[k]?.flagged) {
          delete state.progress[k].flagged;
          if (!state.progress[k].status) delete state.progress[k];
        }
      });
      saveLocalState();
      applyFilters(true);
      showToast('Usunięto wszystkie flagi');
    });

    // Reset all progress
    el.resetProgressBtn.addEventListener('click', () => {
      if (!confirm('Czy na pewno wyzerować cały postęp nauki i flagi?')) return;
      state.progress = {};
      saveLocalState();
      applyFilters(false);
      closeModal();
      showToast('Wyzerowano cały postęp');
    });

    // Keyboard shortcuts
    document.addEventListener('keydown', (e) => {
      if (
        e.target.tagName === 'INPUT' ||
        e.target.tagName === 'TEXTAREA' ||
        e.target.tagName === 'SELECT' ||
        !el.settingsModal.classList.contains('hidden')
      ) {
        if (e.key === 'Escape') closeModal();
        return;
      }
      if (state.viewMode !== 'study' || !state.filteredCards.length) return;

      if (e.code === 'Space' || e.key === 'Enter') {
        e.preventDefault();
        flipCard();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        goToCard(1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goToCard(-1);
      } else if (e.key === '1') {
        e.preventDefault();
        gradeCurrentCard('review');
      } else if (e.key === '2') {
        e.preventDefault();
        gradeCurrentCard('known');
      } else if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        toggleFlagCurrentCard();
      }
    });

    setupTouchGestures();
  }

  // Init
  loadLocalState();
  applyTheme();
  bindEvents();
  loadFlashcards();
})();
