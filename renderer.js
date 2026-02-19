const state = {
  currentClass: null,
  currentDeck: null,
  cards: [],
  cardIndex: 0,
  flipped: false,
  expandedClasses: new Set()
};

const classListEl = document.getElementById('class-list');
const createClassBtn = document.getElementById('create-class-btn');
const emptyStateEl = document.getElementById('empty-state');
const flashcardViewEl = document.getElementById('flashcard-view');
const cardEl = document.getElementById('card');
const cardTextEl = document.getElementById('card-text');
const counterEl = document.getElementById('counter');
const hintEl = document.getElementById('hint');
const modalOverlay = document.getElementById('modal-overlay');
const modalInput = document.getElementById('modal-input');
const modalCancel = document.getElementById('modal-cancel');
const modalConfirm = document.getElementById('modal-confirm');

function showModal() {
  return new Promise((resolve) => {
    modalInput.value = '';
    modalOverlay.classList.add('visible');
    modalInput.focus();

    function cleanup() {
      modalOverlay.classList.remove('visible');
      modalConfirm.removeEventListener('click', onConfirm);
      modalCancel.removeEventListener('click', onCancel);
      modalInput.removeEventListener('keydown', onKey);
      modalOverlay.removeEventListener('click', onOverlay);
    }

    function onConfirm() {
      const val = modalInput.value.trim();
      cleanup();
      resolve(val || null);
    }

    function onCancel() {
      cleanup();
      resolve(null);
    }

    function onKey(e) {
      if (e.key === 'Enter') onConfirm();
      if (e.key === 'Escape') onCancel();
    }

    function onOverlay(e) {
      if (e.target === modalOverlay) onCancel();
    }

    modalConfirm.addEventListener('click', onConfirm);
    modalCancel.addEventListener('click', onCancel);
    modalInput.addEventListener('keydown', onKey);
    modalOverlay.addEventListener('click', onOverlay);
  });
}

const modalTitle = document.getElementById('modal-title');

function showConfirm(message) {
  return new Promise((resolve) => {
    modalInput.style.display = 'none';
    modalTitle.textContent = message;
    modalConfirm.textContent = 'Delete';
    modalConfirm.classList.add('danger');
    modalOverlay.classList.add('visible');

    function cleanup() {
      modalOverlay.classList.remove('visible');
      modalInput.style.display = '';
      modalTitle.textContent = 'Enter class name';
      modalConfirm.textContent = 'Create';
      modalConfirm.classList.remove('danger');
      modalConfirm.removeEventListener('click', onConfirm);
      modalCancel.removeEventListener('click', onCancel);
      document.removeEventListener('keydown', onKey);
      modalOverlay.removeEventListener('click', onOverlay);
    }

    function onConfirm() {
      cleanup();
      resolve(true);
    }

    function onCancel() {
      cleanup();
      resolve(false);
    }

    function onKey(e) {
      if (e.key === 'Enter') onConfirm();
      if (e.key === 'Escape') onCancel();
    }

    function onOverlay(e) {
      if (e.target === modalOverlay) onCancel();
    }

    modalConfirm.addEventListener('click', onConfirm);
    modalCancel.addEventListener('click', onCancel);
    document.addEventListener('keydown', onKey);
    modalOverlay.addEventListener('click', onOverlay);
  });
}

const contextMenu = document.createElement('div');
contextMenu.className = 'context-menu';
contextMenu.style.display = 'none';
document.body.appendChild(contextMenu);

document.addEventListener('click', () => {
  contextMenu.style.display = 'none';
});

function showContextMenu(e, items) {
  e.preventDefault();
  e.stopPropagation();

  contextMenu.innerHTML = '';
  for (const item of items) {
    const option = document.createElement('div');
    option.className = 'context-menu-item' + (item.danger ? ' danger' : '');
    option.textContent = item.label;
    option.addEventListener('click', (ev) => {
      ev.stopPropagation();
      contextMenu.style.display = 'none';
      item.action();
    });
    contextMenu.appendChild(option);
  }

  contextMenu.style.display = 'block';
  contextMenu.style.left = `${e.clientX}px`;
  contextMenu.style.top = `${e.clientY}px`;

  const rect = contextMenu.getBoundingClientRect();
  if (rect.right > window.innerWidth) {
    contextMenu.style.left = `${window.innerWidth - rect.width - 4}px`;
  }
  if (rect.bottom > window.innerHeight) {
    contextMenu.style.top = `${window.innerHeight - rect.height - 4}px`;
  }
}

function resetToEmptyState() {
  state.currentClass = null;
  state.currentDeck = null;
  state.cards = [];
  state.cardIndex = 0;
  state.flipped = false;
  flashcardViewEl.classList.remove('visible');
  emptyStateEl.style.display = '';
}

async function renderSidebar() {
  const classes = await window.api.listClasses();
  classListEl.innerHTML = '';

  for (const cls of classes) {
    const row = document.createElement('div');
    row.className = 'class-row';

    const arrow = document.createElement('span');
    arrow.className = 'class-arrow';
    arrow.textContent = state.expandedClasses.has(cls) ? '▼' : '▶';

    const name = document.createElement('span');
    name.className = 'class-name';
    name.textContent = cls;

    const addBtn = document.createElement('button');
    addBtn.className = 'add-deck-btn';
    addBtn.textContent = '+';
    addBtn.title = 'Add Deck';

    addBtn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const result = await window.api.importDeck(cls);
      if (result) {
        state.expandedClasses.add(cls);
        await renderSidebar();
      }
    });

    row.addEventListener('click', () => {
      if (state.expandedClasses.has(cls)) {
        state.expandedClasses.delete(cls);
      } else {
        state.expandedClasses.add(cls);
      }
      renderSidebar();
    });

    row.addEventListener('contextmenu', (e) => {
      showContextMenu(e, [{
        label: 'Delete Class',
        danger: true,
        action: async () => {
          const confirmed = await showConfirm(`Delete "${cls}" and all its decks?`);
          if (!confirmed) return;
          const result = await window.api.deleteClass(cls);
          if (result.error) { alert(result.error); return; }
          if (state.currentClass === cls) resetToEmptyState();
          state.expandedClasses.delete(cls);
          await renderSidebar();
        }
      }]);
    });

    row.appendChild(arrow);
    row.appendChild(name);
    row.appendChild(addBtn);
    classListEl.appendChild(row);

    if (state.expandedClasses.has(cls)) {
      const decks = await window.api.listDecks(cls);
      const deckList = document.createElement('div');
      deckList.className = 'deck-list';

      for (const deck of decks) {
        const deckItem = document.createElement('div');
        deckItem.className = 'deck-item';
        if (state.currentClass === cls && state.currentDeck === deck) {
          deckItem.classList.add('active');
        }
        deckItem.textContent = deck.replace(/\.csv$/i, '');

        deckItem.addEventListener('click', () => loadDeck(cls, deck));

        deckItem.addEventListener('contextmenu', (e) => {
          showContextMenu(e, [{
            label: 'Delete Deck',
            danger: true,
            action: async () => {
              const displayName = deck.replace(/\.csv$/i, '');
              const confirmed = await showConfirm(`Delete deck "${displayName}"?`);
              if (!confirmed) return;
              const result = await window.api.deleteDeck(cls, deck);
              if (result.error) { alert(result.error); return; }
              if (state.currentClass === cls && state.currentDeck === deck) resetToEmptyState();
              await renderSidebar();
            }
          }]);
        });

        deckList.appendChild(deckItem);
      }

      classListEl.appendChild(deckList);
    }
  }
}

async function loadDeck(className, deckName) {
  const result = await window.api.loadDeck(className, deckName);

  if (result.error) {
    alert(result.error);
    return;
  }

  if (result.cards.length === 0) {
    alert('This deck has no cards.');
    return;
  }

  state.currentClass = className;
  state.currentDeck = deckName;
  state.cards = result.cards;
  state.cardIndex = 0;
  state.flipped = false;

  emptyStateEl.style.display = 'none';
  flashcardViewEl.classList.add('visible');

  renderCard();
  renderSidebar();
}

function renderCard() {
  const card = state.cards[state.cardIndex];
  cardTextEl.textContent = state.flipped ? card.answer : card.question;
  counterEl.textContent = `${state.cardIndex + 1} / ${state.cards.length}`;

  const color = state.flipped ? '#c94040' : '#40c970';
  counterEl.style.color = color;
  hintEl.style.color = color;

  if (!state.flipped) {
    hintEl.textContent = 'Click to flip';
  } else if (state.cardIndex < state.cards.length - 1) {
    hintEl.textContent = 'Click for next card';
  } else {
    hintEl.textContent = 'End of deck';
  }
}

cardEl.addEventListener('click', () => {
  if (state.cards.length === 0) return;

  if (!state.flipped) {
    state.flipped = true;
    renderCard();
  } else if (state.cardIndex < state.cards.length - 1) {
    state.cardIndex++;
    state.flipped = false;
    renderCard();
  } else {
    resetToEmptyState();
    return;
  }
});

createClassBtn.addEventListener('click', async () => {
  const name = await showModal();
  if (!name) return;

  const result = await window.api.createClass(name);
  if (result.error) {
    alert(result.error);
    return;
  }

  state.expandedClasses.add(result.name);
  await renderSidebar();
});

renderSidebar();
