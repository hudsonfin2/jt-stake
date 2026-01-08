import puppeteer from 'puppeteer';

const TARGET_URL = 'https://jt-rocket.life/en/sportsbook';

async function analyzeAPI() {
  console.log('🚀 Запускаем браузер...');

  const browser = await puppeteer.launch({
    headless: false, // Показываем браузер для отладки
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  const page = await browser.newPage();

  // Массив для сбора API запросов
  const apiRequests = [];
  const wsMessages = [];

  // Перехватываем все сетевые запросы
  await page.setRequestInterception(true);

  page.on('request', request => {
    const url = request.url();
    const method = request.method();
    const headers = request.headers();
    const postData = request.postData();

    // Фильтруем только API запросы (не статика)
    if (!url.includes('.js') &&
        !url.includes('.css') &&
        !url.includes('.png') &&
        !url.includes('.jpg') &&
        !url.includes('.svg') &&
        !url.includes('.woff') &&
        !url.includes('fonts') &&
        !url.includes('analytics') &&
        !url.includes('google')) {

      apiRequests.push({
        url,
        method,
        headers: headers,
        postData: postData ? postData.substring(0, 500) : null
      });

      console.log(`\n📡 REQUEST: ${method} ${url}`);
      if (postData) {
        console.log(`   Body: ${postData.substring(0, 200)}...`);
      }
    }

    request.continue();
  });

  // Перехватываем ответы
  page.on('response', async response => {
    const url = response.url();
    const status = response.status();

    // Логируем API ответы
    if (url.includes('api') ||
        url.includes('feed') ||
        url.includes('sport') ||
        url.includes('event') ||
        url.includes('match') ||
        url.includes('odds') ||
        url.includes('line') ||
        url.includes('bet')) {

      try {
        const contentType = response.headers()['content-type'] || '';
        if (contentType.includes('json')) {
          const json = await response.json();
          console.log(`\n✅ RESPONSE ${status}: ${url}`);
          console.log(`   Data: ${JSON.stringify(json).substring(0, 500)}...`);
        }
      } catch (e) {
        // Игнорируем ошибки парсинга
      }
    }
  });

  // Слушаем WebSocket сообщения
  const cdp = await page.target().createCDPSession();
  await cdp.send('Network.enable');

  cdp.on('Network.webSocketFrameReceived', ({ response }) => {
    console.log(`\n🔌 WS RECEIVED: ${response.payloadData.substring(0, 300)}...`);
    wsMessages.push({ type: 'received', data: response.payloadData });
  });

  cdp.on('Network.webSocketFrameSent', ({ response }) => {
    console.log(`\n🔌 WS SENT: ${response.payloadData}`);
    wsMessages.push({ type: 'sent', data: response.payloadData });
  });

  cdp.on('Network.webSocketCreated', ({ url }) => {
    console.log(`\n🔌 WS CREATED: ${url}`);
  });

  console.log(`\n📌 Переходим на ${TARGET_URL}...`);

  try {
    await page.goto(TARGET_URL, {
      waitUntil: 'networkidle0',
      timeout: 60000
    });

    console.log('\n✅ Страница загружена!');

    // Ждём доп. загрузки данных
    await new Promise(resolve => setTimeout(resolve, 10000));

    // Пробуем кликнуть на разные секции
    console.log('\n🔍 Ищем элементы спортбука...');

    // Получаем HTML страницы для анализа
    const html = await page.content();

    // Ищем ссылки на спортивные секции
    const links = await page.evaluate(() => {
      const allLinks = Array.from(document.querySelectorAll('a'));
      return allLinks
        .filter(a => a.href.includes('sport') || a.href.includes('football') || a.href.includes('tennis'))
        .map(a => ({ href: a.href, text: a.innerText }));
    });

    console.log('\n📋 Найденные ссылки:', links);

    // Пробуем найти iframe
    const iframes = await page.evaluate(() => {
      return Array.from(document.querySelectorAll('iframe')).map(f => f.src);
    });

    console.log('\n📋 Найденные iframe:', iframes);

  } catch (error) {
    console.error('❌ Ошибка:', error.message);
  }

  console.log('\n\n📊 ИТОГО СОБРАНО ЗАПРОСОВ:', apiRequests.length);
  console.log('\n📊 ИТОГО WS СООБЩЕНИЙ:', wsMessages.length);

  // Сохраняем результаты
  const fs = await import('fs');
  fs.writeFileSync('api-requests.json', JSON.stringify(apiRequests, null, 2));
  fs.writeFileSync('ws-messages.json', JSON.stringify(wsMessages, null, 2));

  console.log('\n💾 Результаты сохранены в api-requests.json и ws-messages.json');

  // Оставляем браузер открытым для ручного исследования
  console.log('\n⏳ Браузер остается открытым. Нажмите Ctrl+C для выхода.');

  // Держим скрипт активным
  await new Promise(() => {});
}

analyzeAPI().catch(console.error);
