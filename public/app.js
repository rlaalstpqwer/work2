const form = document.querySelector('#lookup');
const dateInput = document.querySelector('#date');
const todayButton = document.querySelector('#today');
const heading = document.querySelector('#result-title');
const status = document.querySelector('#status');
const results = document.querySelector('#meals');
const labelFormat = new Intl.DateTimeFormat('ko-KR', {
  month: 'long', day: 'numeric', weekday: 'short', timeZone: 'Asia/Seoul',
});
let activeRequest;

function todayInKorea() {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date());
}

function element(tag, value, className) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (value) node.textContent = value;
  return node;
}

function list(items, className) {
  const node = element('ul', '', className);
  node.append(...items.map(item => element('li', item)));
  return node;
}

function renderMeal(meal) {
  const card = element('article', '', 'surface meal');
  const header = element('div', '', 'meal-header');
  header.append(element('h3', meal.name));
  if (meal.energy) header.append(element('p', meal.energy, 'energy'));
  card.append(header);
  card.append(meal.dishes.length ? list(meal.dishes, 'dishes') : element('p', '등록된 메뉴가 없습니다.'));

  for (const [label, items] of [['영양 정보', meal.nutrition], ['원산지 정보', meal.origins]]) {
    if (!items.length) continue;
    const details = element('details');
    details.append(element('summary', label), list(items));
    card.append(details);
  }
  return card;
}

function setStatus(message, isError = false) {
  status.textContent = message;
  status.hidden = !message;
  status.dataset.error = String(isError);
}

async function lookup() {
  if (!form.reportValidity()) return;
  activeRequest?.abort();
  const request = new AbortController();
  activeRequest = request;
  const date = dateInput.value;
  results.replaceChildren();
  heading.textContent = labelFormat.format(new Date(date + 'T00:00:00Z')) + ' 급식 식단';
  setStatus('급식 정보를 불러오는 중입니다.');
  try {
    const response = await fetch('/api/meals?' + new URLSearchParams({ date }), {
      signal: request.signal,
    });
    const data = await response.json();
    if (request.signal.aborted) return;
    if (!response.ok) throw new Error(data.error);
    setStatus(data.meals.length ? '' : '선택한 날짜에 등록된 급식 정보가 없습니다.');
    results.replaceChildren(...data.meals.map(renderMeal));
  } catch (error) {
    if (request.signal.aborted) return;
    setStatus(error instanceof TypeError ? '서버에 연결할 수 없습니다. 잠시 후 다시 조회해 주세요.' : error.message, true);
  }
}

form.addEventListener('submit', event => {
  event.preventDefault();
  void lookup();
});
todayButton.addEventListener('click', () => {
  dateInput.value = todayInKorea();
  void lookup();
});

dateInput.value = todayInKorea();
void lookup();
