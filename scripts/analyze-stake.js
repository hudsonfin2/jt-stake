import { chromium } from 'playwright';
import fs from 'fs';

const TARGET_URL = 'https://stake.ac/sports/home';

async function analyzeStakeAPI() {
  console.log('🚀 Запускаем браузер для анализа Stake.ac...');

  const browser = await chromium.launch({
    headless: false, // Показываем браузер для отладки
  });

  const context = await browser.newContext({
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
  });

  const page = await context.newPage();

  // Массивы для сбора данных
  const apiRequests = [];
  const graphqlQueries = [];
  const wsMessages = [];

  // Перехватываем все сетевые запросы
  page.on('request', request => {
    const url = request.url();
    const method = request.method();
    const postData = request.postData();

    // Ищем GraphQL запросы
    if (url.includes('graphql') || url.includes('_api')) {
      const requestData = {
        url,
        method,
        postData: postData || null
      };

      apiRequests.push(requestData);

      console.log(`\n📡 GRAPHQL REQUEST: ${method} ${url}`);
      if (postData) {
        try {
          const parsed = JSON.parse(postData);
          console.log(`   Operation: ${parsed.operationName || 'unknown'}`);
          console.log(`   Query: ${(parsed.query || '').substring(0, 200)}...`);

          graphqlQueries.push({
            operationName: parsed.operationName,
            query: parsed.query,
            variables: parsed.variables
          });
        } catch (e) {
          console.log(`   Body: ${postData.substring(0, 300)}...`);
        }
      }
    }
    // Ищем API запросы связанные со спортом
    else if (url.includes('sport') ||
             url.includes('fixture') ||
             url.includes('event') ||
             url.includes('match') ||
             url.includes('odds') ||
             url.includes('market') ||
             url.includes('bet')) {

      apiRequests.push({
        url,
        method,
        postData: postData ? postData.substring(0, 1000) : null
      });

      console.log(`\n📡 API REQUEST: ${method} ${url}`);
    }
  });

  // Перехватываем ответы
  page.on('response', async response => {
    const url = response.url();
    const status = response.status();

    // Логируем GraphQL и API ответы
    if (url.includes('graphql') || url.includes('_api')) {
      try {
        const contentType = response.headers()['content-type'] || '';
        if (contentType.includes('json')) {
          const json = await response.json();
          console.log(`\n✅ GRAPHQL RESPONSE ${status}: ${url}`);

          // Сохраняем структуру данных
          const dataKeys = json.data ? Object.keys(json.data) : [];
          console.log(`   Data keys: ${dataKeys.join(', ')}`);
          console.log(`   Sample: ${JSON.stringify(json).substring(0, 500)}...`);

          // Сохраняем полный ответ для анализа
          const filename = `stake-response-${Date.now()}.json`;
          fs.writeFileSync(`scripts/${filename}`, JSON.stringify(json, null, 2));
          console.log(`   💾 Saved to ${filename}`);
        }
      } catch (e) {
        // Игнорируем ошибки парсинга
      }
    }
  });

  // Слушаем WebSocket сообщения
  page.on('websocket', ws => {
    console.log(`\n🔌 WS CREATED: ${ws.url()}`);
    wsMessages.push({ type: 'created', url: ws.url(), timestamp: Date.now() });

    ws.on('framereceived', ({ payload }) => {
      const data = typeof payload === 'string' ? payload : payload.toString();
      console.log(`\n🔌 WS RECEIVED: ${data.substring(0, 300)}...`);
      wsMessages.push({ type: 'received', data, timestamp: Date.now() });
    });

    ws.on('framesent', ({ payload }) => {
      const data = typeof payload === 'string' ? payload : payload.toString();
      console.log(`\n🔌 WS SENT: ${data}`);
      wsMessages.push({ type: 'sent', data, timestamp: Date.now() });
    });
  });

  console.log(`\n📌 Переходим на ${TARGET_URL}...`);

  try {
    await page.goto(TARGET_URL, {
      waitUntil: 'networkidle',
      timeout: 60000
    });

    console.log('\n✅ Страница загружена!');

    // Ждём доп. загрузки данных
    console.log('\n⏳ Ждём загрузки данных (15 секунд)...');
    await page.waitForTimeout(15000);

    // Пробуем кликнуть на разные секции спорта
    console.log('\n🔍 Ищем элементы спортбука...');

    // Ищем ссылки на разные виды спорта
    const sportLinks = await page.evaluate(() => {
      const links = [];
      // Ищем ссылки с /sports/ в пути
      document.querySelectorAll('a[href*="/sports/"]').forEach(a => {
        links.push({ href: a.href, text: a.innerText.trim() });
      });
      return links.slice(0, 20);
    });

    console.log('\n📋 Найденные спортивные ссылки:', sportLinks);

    // Пробуем кликнуть на футбол, если найден
    const footballLink = sportLinks.find(l =>
      l.text.toLowerCase().includes('football') ||
      l.text.toLowerCase().includes('soccer') ||
      l.href.includes('soccer') ||
      l.href.includes('football')
    );

    if (footballLink) {
      console.log(`\n🔍 Переходим на футбол: ${footballLink.href}`);
      await page.goto(footballLink.href, { waitUntil: 'networkidle', timeout: 30000 });
      await page.waitForTimeout(10000);
    }

    // Пробуем кликнуть на Live
    const liveLink = sportLinks.find(l =>
      l.text.toLowerCase().includes('live') ||
      l.href.includes('live')
    );

    if (liveLink) {
      console.log(`\n🔍 Переходим на Live: ${liveLink.href}`);
      await page.goto(liveLink.href, { waitUntil: 'networkidle', timeout: 30000 });
      await page.waitForTimeout(10000);
    }

  } catch (error) {
    console.error('❌ Ошибка:', error.message);
  }

  console.log('\n\n' + '='.repeat(60));
  console.log('📊 ИТОГО СОБРАНО:');
  console.log(`   API запросов: ${apiRequests.length}`);
  console.log(`   GraphQL запросов: ${graphqlQueries.length}`);
  console.log(`   WS сообщений: ${wsMessages.length}`);
  console.log('='.repeat(60));

  // Сохраняем результаты
  fs.writeFileSync('scripts/stake-api-requests.json', JSON.stringify(apiRequests, null, 2));
  fs.writeFileSync('scripts/stake-graphql-queries.json', JSON.stringify(graphqlQueries, null, 2));
  fs.writeFileSync('scripts/stake-ws-messages.json', JSON.stringify(wsMessages, null, 2));

  console.log('\n💾 Результаты сохранены:');
  console.log('   - scripts/stake-api-requests.json');
  console.log('   - scripts/stake-graphql-queries.json');
  console.log('   - scripts/stake-ws-messages.json');

  // Выводим найденные GraphQL операции
  if (graphqlQueries.length > 0) {
    console.log('\n📋 Найденные GraphQL операции:');
    const operations = [...new Set(graphqlQueries.map(q => q.operationName))];
    operations.forEach(op => console.log(`   - ${op}`));
  }

  console.log('\n⏳ Браузер остается открытым для ручного исследования.');
  console.log('   Вы можете покликать по сайту, чтобы собрать больше запросов.');
  console.log('   Нажмите Ctrl+C для выхода.');

  // Держим скрипт активным
  await new Promise(() => {});
}

analyzeStakeAPI().catch(console.error);
