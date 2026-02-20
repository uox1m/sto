// ====================================================
// script.js – Клиентская логика формы сбора данных
// ====================================================

// !!! ВАЖНО: Замените эту строку на URL вашего Google Apps Script !!!
const SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbyQUckCVIZjLE7ojA8HzgD-36UiZNHv0kuzD7ZCtqKORgiNJjUiozUXUbeDyKXOYS31Og/exec';

// ====================================================
// Управление отображением сообщений (уведомления)
// ====================================================

/**
 * Показывает сообщение об успехе или ошибке.
 * @param {string} type - 'success' или 'error'
 * @param {string} text - Текст ошибки (для type='error')
 */
function showMessage(type, text = '') {
    hideMessage(); // сначала скрываем все старые сообщения

    if (type === 'success') {
        const successMsg = document.getElementById('successMessage');
        successMsg.style.display = 'flex';
    } else if (type === 'error') {
        const errorMsg = document.getElementById('errorMessage');
        const errorText = document.getElementById('errorText');
        errorText.textContent = text || 'Произошла ошибка.';
        errorMsg.style.display = 'flex';
    }
}

/** Скрывает все сообщения (уведомления) */
function hideMessage() {
    document.querySelectorAll('.message').forEach(msg => {
        msg.style.display = 'none';
    });
}

/** Показывает или скрывает индикатор загрузки */
function showLoading(show) {
    const loading = document.getElementById('loading');
    loading.style.display = show ? 'block' : 'none';
}

/** Очищает все поля формы и скрывает сообщения */
function resetForm() {
    document.getElementById('dataForm').reset();
    hideMessage();
}

// ====================================================
// Форматирование и валидация телефона (российский формат)
// ====================================================

/**
 * Форматирует введённый номер в виде 8 (XXX) XXX-XX-XX
 * Автоматически заменяет первую цифру 7 на 8, если пользователь начал с 7.
 */
function formatPhone(event) {
    let input = event.target;
    let value = input.value.replace(/\D/g, ''); // удаляем всё, кроме цифр

    if (value.length === 0) {
        input.value = '';
        return;
    }

    // Если первая цифра не 7 и не 8 – ставим 8 принудительно
    if (value[0] !== '7' && value[0] !== '8') {
        value = '8' + value;
    } else if (value[0] === '7') {
        // Заменяем 7 на 8 (российский стандарт)
        value = '8' + value.substring(1);
    }

    // Построение форматированной строки: 8 (XXX) XXX-XX-XX
    let formatted = '8';

    if (value.length > 1) {
        formatted += ' (' + value.substring(1, 4);
    }
    if (value.length >= 4) {
        formatted += ') ' + value.substring(4, 7);
    }
    if (value.length >= 7) {
        formatted += '-' + value.substring(7, 9);
    }
    if (value.length >= 9) {
        formatted += '-' + value.substring(9, 11);
    }

    input.value = formatted;
}

/**
 * Проверяет, корректен ли номер телефона.
 * @param {string} phone - Номер с форматированием
 * @returns {boolean} true, если номер содержит 11 цифр и начинается с 8
 */
function validatePhone(phone) {
    const digits = phone.replace(/\D/g, '');
    return digits.length === 11 && digits[0] === '8';
}

// ====================================================
// Отправка данных на сервер (Google Apps Script)
// ====================================================

/**
 * Обработчик отправки формы.
 * Собирает данные, выполняет клиентскую валидацию,
 * отправляет POST-запрос на Google Apps Script и обрабатывает ответ.
 */
async function submitForm(event) {
    event.preventDefault(); // предотвращаем стандартную отправку формы

    // Собираем данные из полей
    const formData = {
        city: document.getElementById('city').value,
        client_name: document.getElementById('client_name').value,
        client_phone: document.getElementById('client_phone').value,
        friend_name: document.getElementById('friend_name').value,
        friend_phone: document.getElementById('friend_phone').value
    };

    // === Клиентская валидация ===
    if (!formData.city) {
        showMessage('error', 'Пожалуйста, выберите город.');
        return;
    }
    if (!formData.client_name || !formData.friend_name) {
        showMessage('error', 'Пожалуйста, заполните все поля ФИО.');
        return;
    }
    if (!validatePhone(formData.client_phone) || !validatePhone(formData.friend_phone)) {
        showMessage('error', 'Проверьте номера телефонов. Формат: 8 (XXX) XXX-XX-XX');
        return;
    }
    // Проверка на совпадение номеров клиента и друга (дополнительно до отправки)
    if (formData.client_phone === formData.friend_phone) {
        showMessage('error', 'Номера клиента и друга не могут совпадать!');
        return;
    }

    showLoading(true); // включаем индикатор загрузки

    try {
        // Отправляем POST-запрос (mode не указываем – по умолчанию cors)
        const response = await fetch(SCRIPT_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain' },
            body: JSON.stringify(formData)
        });

        // Парсим JSON-ответ от Google Apps Script
        const result = await response.json();

        if (result.result === 'success') {
            // Успешно – показываем зелёное уведомление и очищаем форму
            showMessage('success');
            setTimeout(resetForm, 2000);
        } else {
            // Обрабатываем возможные ошибки, пришедшие с сервера
            let errorText = 'Ошибка сервера';
            if (result.error === 'duplicate_client') {
                errorText = 'Этот номер телефона клиента уже существует в базе!';
            } else if (result.error === 'duplicate_friend') {
                errorText = 'Этот номер телефона друга уже существует в базе!';
            } else if (result.error === 'phones_match') {
                errorText = 'Номера клиента и друга не могут совпадать!';
            } else if (result.error) {
                errorText = result.error; // любое другое сообщение об ошибке
            }
            showMessage('error', errorText);
        }
    } catch (error) {
        // Ошибка сети или другой сбой
        showMessage('error', 'Ошибка сети: ' + error.message);
        console.error('Ошибка:', error);
    } finally {
        showLoading(false); // выключаем индикатор загрузки
    }
}

// ====================================================
// Инициализация при загрузке страницы
// ====================================================

document.addEventListener('DOMContentLoaded', () => {
    // Назначаем обработчик отправки формы
    document.getElementById('dataForm').addEventListener('submit', submitForm);

    // Обработчик кнопки "Очистить форму"
    document.getElementById('resetBtn').addEventListener('click', resetForm);

    // Добавляем форматирование телефонов при вводе
    const phoneInputs = document.querySelectorAll('input[type="tel"]');
    phoneInputs.forEach(input => {
        input.addEventListener('input', formatPhone);
    });

    // Если URL скрипта не заменён – показываем предупреждение
    if (SCRIPT_URL.includes('ВАШ_ИДЕНТИФИКАТОР')) {
        showMessage('error', 'ВНИМАНИЕ: Замените SCRIPT_URL в файле script.js на реальный адрес вашего Google Apps Script!');
    }

    // Дополнительно: можно установить начальное форматирование, если поле не пустое
    phoneInputs.forEach(input => {
        if (input.value) formatPhone({ target: input });
    });
});

// Делаем функцию hideMessage глобальной, чтобы она вызывалась из HTML (кнопка закрытия)
window.hideMessage = hideMessage;