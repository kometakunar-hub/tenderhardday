/**
 * TenderHardDay — логика приложения
 */

const MAX_STICKERS = 50;
const MAX_INPUT_LENGTH = 50;

const STORAGE_KEYS = {
    kanban: 'tender_hard_day_kanban',
    control: 'tender_hard_day_control',
    lastCheck: 'tender_hard_day_last_check'
};

// DOM элементы
const addLeftBtn = document.getElementById('add-left-btn');
const addRightBtn = document.getElementById('add-right-btn');
const kanbanGrid = document.getElementById('kanban-grid');
const controlList = document.getElementById('control-list');
const modalOverlay = document.getElementById('modal-overlay');
const modalTitle = document.getElementById('modal-title');
const taskInput = document.getElementById('task-input');
const charCount = document.getElementById('char-count');
const modalSave = document.getElementById('modal-save');
const modalCancel = document.getElementById('modal-cancel');

let currentModalType = null; // 'left' | 'right'
let activeStickerId = null;  // id активного стикера

// ==================== Инициализация ====================

document.addEventListener('DOMContentLoaded', () => {
    loadData();
    updateLeftButtonState();
    setupMidnightCleanup();
    setupServiceWorker();
});

function setupServiceWorker() {
    if ('serviceWorker' in navigator) {
        navigator.serviceWorker.register('service-worker.js')
            .then(reg => console.log('Service Worker зарегистрирован:', reg.scope))
            .catch(err => console.error('Ошибка регистрации Service Worker:', err));
    }
}

// ==================== Данные ====================

function loadData() {
    const kanbanData = getFromStorage(STORAGE_KEYS.kanban, []);
    const controlData = getFromStorage(STORAGE_KEYS.control, []);

    renderKanban(kanbanData);
    renderControl(controlData);

    // Проверка на пропущенную полночь
    const lastCheck = getFromStorage(STORAGE_KEYS.lastCheck, null);
    if (lastCheck && isNewDay(new Date(lastCheck), new Date())) {
        cleanupCompletedControlTasks();
    }
    saveToStorage(STORAGE_KEYS.lastCheck, new Date().toISOString());
}

function getFromStorage(key, defaultValue) {
    try {
        const data = localStorage.getItem(key);
        return data ? JSON.parse(data) : defaultValue;
    } catch (e) {
        console.error('Ошибка чтения localStorage:', e);
        return defaultValue;
    }
}

function saveToStorage(key, value) {
    try {
        localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {
        console.error('Ошибка записи localStorage:', e);
    }
}

// ==================== Канбан ====================

function renderKanban(items) {
    kanbanGrid.innerHTML = '';
    items.forEach(item => {
        const sticker = createStickerElement(item);
        kanbanGrid.appendChild(sticker);
    });
    updateLeftButtonState();
}

function createStickerElement(item) {
    const sticker = document.createElement('div');
    sticker.className = 'sticker';
    sticker.dataset.id = item.id;
    sticker.textContent = item.text;

    const actions = document.createElement('div');
    actions.className = 'sticker-actions';

    const burnBtn = document.createElement('button');
    burnBtn.className = 'btn btn-accent';
    burnBtn.textContent = 'Выполнено';
    burnBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        burnSticker(item.id, sticker);
    });

    const moveBtn = document.createElement('button');
    moveBtn.className = 'btn btn-secondary';
    moveBtn.textContent = 'Перенос';
    moveBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        moveStickerToEnd(item.id);
    });

    actions.appendChild(burnBtn);
    actions.appendChild(moveBtn);
    sticker.appendChild(actions);

    sticker.addEventListener('click', () => {
        toggleStickerActive(sticker, item.id);
    });

    return sticker;
}

function toggleStickerActive(sticker, id) {
    // Закрыть другие активные стикеры
    document.querySelectorAll('.sticker.active').forEach(s => {
        if (s !== sticker) {
            s.classList.remove('active');
        }
    });

    if (sticker.classList.contains('active')) {
        sticker.classList.remove('active');
        activeStickerId = null;
    } else {
        sticker.classList.add('active');
        activeStickerId = id;
    }
}

function updateLeftButtonState() {
    const items = getFromStorage(STORAGE_KEYS.kanban, []);
    addLeftBtn.disabled = items.length >= MAX_STICKERS;
}

function addKanbanTask(text) {
    const items = getFromStorage(STORAGE_KEYS.kanban, []);
    if (items.length >= MAX_STICKERS) return;

    const newItem = {
        id: generateId(),
        text: text.trim()
    };

    items.push(newItem);
    saveToStorage(STORAGE_KEYS.kanban, items);

    const sticker = createStickerElement(newItem);
    kanbanGrid.appendChild(sticker);
    updateLeftButtonState();
}

function moveStickerToEnd(id) {
    const items = getFromStorage(STORAGE_KEYS.kanban, []);
    const index = items.findIndex(i => i.id === id);
    if (index === -1) return;

    const [item] = items.splice(index, 1);
    items.push(item);
    saveToStorage(STORAGE_KEYS.kanban, items);

    // Перемещаем DOM-элемент в конец без полного перерендеривания
    const sticker = kanbanGrid.querySelector(`.sticker[data-id="${id}"]`);
    if (sticker) {
        sticker.classList.remove('active');
        kanbanGrid.appendChild(sticker);
    }
}

function burnSticker(id, stickerElement) {
    stickerElement.classList.remove('active');
    stickerElement.classList.add('burning');

    setTimeout(() => {
        const items = getFromStorage(STORAGE_KEYS.kanban, []);
        const newItems = items.filter(i => i.id !== id);
        saveToStorage(STORAGE_KEYS.kanban, newItems);

        // Удаляем только сгоревший элемент, чтобы остальные плавно сдвинулись
        stickerElement.remove();
        updateLeftButtonState();
    }, 500); // 0.5 секунды
}

// ==================== Задачи на контроль ====================

function renderControl(items) {
    controlList.innerHTML = '';
    items.forEach(item => {
        const li = createControlItemElement(item);
        controlList.appendChild(li);
    });
}

function createControlItemElement(item) {
    const li = document.createElement('li');
    li.className = 'control-item';
    if (item.completed) {
        li.classList.add('completed');
    }
    li.dataset.id = item.id;

    const span = document.createElement('span');
    span.className = 'control-text';
    span.textContent = item.text;

    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.className = 'control-checkbox';
    checkbox.checked = item.completed;
    checkbox.addEventListener('change', () => {
        toggleControlTask(item.id, checkbox.checked);
    });

    li.appendChild(span);
    li.appendChild(checkbox);

    return li;
}

function addControlTask(text) {
    const items = getFromStorage(STORAGE_KEYS.control, []);
    const newItem = {
        id: generateId(),
        text: text.trim(),
        completed: false
    };
    items.push(newItem);
    saveToStorage(STORAGE_KEYS.control, items);

    const li = createControlItemElement(newItem);
    controlList.appendChild(li);
}

function toggleControlTask(id, completed) {
    const items = getFromStorage(STORAGE_KEYS.control, []);
    const item = items.find(i => i.id === id);
    if (!item) return;

    item.completed = completed;
    saveToStorage(STORAGE_KEYS.control, items);

    const li = controlList.querySelector(`[data-id="${id}"]`);
    if (li) {
        li.classList.toggle('completed', completed);
    }
}

function cleanupCompletedControlTasks() {
    const items = getFromStorage(STORAGE_KEYS.control, []);
    const uncompleted = items.filter(i => !i.completed);
    saveToStorage(STORAGE_KEYS.control, uncompleted);
    renderControl(uncompleted);
}

// ==================== Модальное окно ====================

addLeftBtn.addEventListener('click', () => openModal('left'));
addRightBtn.addEventListener('click', () => openModal('right'));
modalCancel.addEventListener('click', closeModal);
modalOverlay.addEventListener('click', (e) => {
    if (e.target === modalOverlay) closeModal();
});

modalSave.addEventListener('click', () => {
    const text = taskInput.value.trim();
    if (!text) return;

    if (currentModalType === 'left') {
        addKanbanTask(text);
    } else {
        addControlTask(text);
    }
    closeModal();
});

// Жесткий лимит 50 символов на уровне события input
taskInput.addEventListener('input', (e) => {
    const value = e.target.value;
    if (value.length > MAX_INPUT_LENGTH) {
        e.target.value = value.slice(0, MAX_INPUT_LENGTH);
    }
    charCount.textContent = e.target.value.length;
});

// Обработка Enter в поле ввода
taskInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
        modalSave.click();
    }
    if (e.key === 'Escape') {
        closeModal();
    }
});

function openModal(type) {
    currentModalType = type;
    modalTitle.textContent = type === 'left'
        ? 'Добавить задачу в работу'
        : 'Добавить задачу на контроль';

    taskInput.value = '';
    charCount.textContent = '0';
    modalOverlay.classList.add('open');
    taskInput.focus();
}

function closeModal() {
    modalOverlay.classList.remove('open');
    currentModalType = null;
}

// ==================== Полночная очистка ====================

function setupMidnightCleanup() {
    const now = new Date();
    const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const msUntilMidnight = tomorrow - now;

    // Первый запуск в полночь
    setTimeout(() => {
        cleanupCompletedControlTasks();
        saveToStorage(STORAGE_KEYS.lastCheck, new Date().toISOString());

        // Затем каждые 24 часа
        setInterval(() => {
            cleanupCompletedControlTasks();
            saveToStorage(STORAGE_KEYS.lastCheck, new Date().toISOString());
        }, 24 * 60 * 60 * 1000);
    }, msUntilMidnight);
}

function isNewDay(lastCheckDate, currentDate) {
    const last = new Date(lastCheckDate);
    return (
        last.getFullYear() !== currentDate.getFullYear() ||
        last.getMonth() !== currentDate.getMonth() ||
        last.getDate() !== currentDate.getDate()
    );
}

// ==================== Утилиты ====================

function generateId() {
    return Date.now().toString(36) + Math.random().toString(36).substr(2, 9);
}

// Закрытие активного стикера при клике вне его
kanbanGrid.addEventListener('click', (e) => {
    if (e.target === kanbanGrid) {
        document.querySelectorAll('.sticker.active').forEach(s => s.classList.remove('active'));
        activeStickerId = null;
    }
});
