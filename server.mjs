import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const assets = new Map([
  ['/', ['index.html', 'text/html']],
  ['/style.css', ['style.css', 'text/css']],
  ['/app.js', ['app.js', 'text/javascript']],
]);

function json(response, status, body) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  response.end(JSON.stringify(body));
}

function isCalendarDate(date) {
  if (!date || !/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const parsed = new Date(date + 'T00:00:00Z');
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date;
}

function splitLines(value) {
  return String(value ?? '').split(/<br\s*\/?>|\r?\n/i).map(line => line.trim()).filter(Boolean);
}

async function serveMeals(response, date) {
  if (!isCalendarDate(date)) {
    return json(response, 400, { error: '올바른 날짜를 입력해 주세요.' });
  }

  const endpoint = new URL('https://open.neis.go.kr/hub/mealServiceDietInfo');
  endpoint.search = new URLSearchParams({
    Type: 'json',
    pIndex: '1',
    pSize: '10',
    ATPT_OFCDC_SC_CODE: 'C10',
    SD_SCHUL_CODE: '7150107',
    MLSV_YMD: date.replaceAll('-', ''),
  });
  const key = process.env.NEIS_API_KEY?.trim();
  if (key) endpoint.searchParams.set('KEY', key);

  try {
    const upstream = await fetch(endpoint, { signal: AbortSignal.timeout(9000) });
    if (!upstream.ok) throw new Error('NEIS HTTP error');
    const payload = await upstream.json();
    const groups = payload.mealServiceDietInfo;
    const result = payload.RESULT ?? groups?.flatMap(group => group.head ?? []).find(item => item.RESULT)?.RESULT;
    if (result?.CODE === 'INFO-200') return json(response, 200, { meals: [] });
    if (result?.CODE === 'ERROR-290') {
      return json(response, 502, { error: '나이스 인증에 실패했습니다. 서버의 NEIS_API_KEY 설정을 확인해 주세요.' });
    }
    if (result?.CODE !== 'INFO-000' || !Array.isArray(groups)) {
      throw new Error('Unexpected NEIS result');
    }

    const meals = groups.flatMap(group => group.row ?? []).map(row => ({
      name: row.MMEAL_SC_NM || '급식',
      energy: row.CAL_INFO ?? '',
      dishes: splitLines(row.DDISH_NM),
      nutrition: splitLines(row.NTR_INFO),
      origins: splitLines(row.ORPLC_INFO),
    }));
    return json(response, 200, { meals });
  } catch {
    return json(response, 502, { error: '나이스에서 급식 정보를 불러오지 못했습니다. 잠시 후 다시 조회해 주세요.' });
  }
}

const server = createServer(async (request, response) => {
  if (request.method !== 'GET') return json(response, 405, { error: '지원하지 않는 요청입니다.' });
  const url = new URL(request.url, 'http://localhost');
  if (url.pathname === '/api/meals') return serveMeals(response, url.searchParams.get('date'));

  const asset = assets.get(url.pathname);
  if (!asset) return json(response, 404, { error: '페이지를 찾을 수 없습니다.' });
  const [file, type] = asset;
  try {
    const content = await readFile(new URL('./public/' + file, import.meta.url));
    response.writeHead(200, { 'Content-Type': type + '; charset=utf-8' });
    response.end(content);
  } catch {
    json(response, 500, { error: '페이지를 불러오지 못했습니다.' });
  }
});

const port = Number(process.env.PORT || 3000);
server.listen(port, '127.0.0.1', () => {
  console.log('급식 조회 앱 http://127.0.0.1:' + server.address().port);
});
