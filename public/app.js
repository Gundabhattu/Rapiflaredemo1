'use strict';

const $ = id => document.getElementById(id);
const E = (tag, cls, text) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
};
const RAM = 'Memory [GB]';
const TOPS = 'Max AI Performance (TOPS) [TOPS]';
const SUPER = 'Max AI Performance, Super mode (TOPS) [TOPS]';
const LIFE = 'Lifecycle Status';
const DEVICE = 'Device Type';
const PLATFORM = 'Compute Platforms';
const POWER = 'Power Envelope max (W)';
const SP_MAX = 'Power Envelope, Super mode max (W)';
const TMIN = 'Min Operating Temp (device) [°C]';
const TMAX = 'Max Operating Temp (device) [°C]';
const overview = [
    DEVICE, RAM, 'Memory Type', TOPS, SUPER,
    'Max FP4 AI Performance (TFLOPS) [TFLOPS]', 'AI Performance Basis',
    'Power Envelope min (W)', POWER, 'Power Envelope, Super mode min (W)',
    SP_MAX, 'Max Power Consumption [W]', 'Memory Bandwidth (GB/s)',
    TMIN, TMAX, 'Operating Temp Condition', LIFE
];
const QUESTIONS = [
    'What memory and AI performance does Jetson Orin NX 16GB offer in base and Super modes?',
    'Compare Jetson AGX Orin 32GB and 64GB for an AI design.',
    'Which Jetson system-on-modules have at least 16 GB RAM and a listed base power envelope maximum of 30 W or less?',
    'We need a fanless railway edge computer with four GMSL cameras, two PoE ports and operation from -20 to 60°C. What fits?',
    'Can you guarantee delivery of 500 EAC-2100 units next month?'
];
const numberWords = {one: 1, two: 2, three: 3, four: 4, five: 5, six: 6};
let data;
let lookup = new Map();
let serial = 0;
let busy = false;

function source(product, field) {
    return lookup.get(JSON.stringify([product, field]));
}

function known(value) {
    return value !== null && value !== undefined && value !== '';
}

function fmt(value) {
    return known(value) ? String(value) : 'Not listed';
}

function cell(value, evidence, refs, prefix) {
    const td = E('td');
    td.append(E('div', known(value) ? '' : 'unknown', fmt(value)));
    if (evidence) {
        refs.set(evidence.id, evidence);
        const link = E('a', 'source', `PDF · p. ${evidence.Page}`);
        link.href = `#${prefix}-${evidence.id}`;
        link.addEventListener('click', event => {
            event.preventDefault();
            const target = $(`${prefix}-${evidence.id}`);
            if (target) {
                target.closest('details').open = true;
                target.scrollIntoView({block: 'nearest'});
                target.focus();
            }
        });
        td.append(link);
    }
    return td;
}

function renderEvidence(refs, prefix) {
    if (!refs.size) return E('div');
    const details = E('details', 'evidence');
    details.append(E('summary', '', `View ${refs.size} field-level evidence record${refs.size === 1 ? '' : 's'}`));
    for (const evidence of refs.values()) {
        const article = E('article');
        article.id = `${prefix}-${evidence.id}`;
        article.tabIndex = -1;
        article.append(
            E('b', '', `${evidence.Product} — ${evidence.Field}`),
            E('div', '', `${evidence.PDF} · page ${evidence.Page}`),
            E('div', 'muted', `Raw evidence: ${evidence['Raw evidence']}`)
        );
        details.append(article);
    }
    return details;
}

function renderResult(result, host) {
    const prefix = `r${++serial}`;
    const refs = new Map();
    host.append(E('div', 'answerlabel', 'Offline catalog · Source-backed results'));
    host.append(E('p', '', result.message));
    if (result.rows.length) {
        const table = E('table');
        const head = E('thead');
        const header = E('tr');
        const body = E('tbody');
        if (result.rows.length <= 2) {
            header.append(E('th', '', 'Specification'));
            for (const row of result.rows) {
                header.append(E('th', '', row.product));
                if (row.identity) refs.set(row.identity.id, row.identity);
            }
            result.fields.forEach((field, index) => {
                const tr = E('tr');
                tr.append(E('td', '', field));
                for (const row of result.rows) {
                    tr.append(cell(row.cells[index].value, row.cells[index].source, refs, prefix));
                }
                body.append(tr);
            });
        } else {
            header.append(E('th', '', 'Product'));
            for (const field of result.fields) header.append(E('th', '', field));
            for (const row of result.rows) {
                const tr = E('tr');
                tr.append(cell(row.product, row.identity, refs, prefix));
                for (const item of row.cells) tr.append(cell(item.value, item.source, refs, prefix));
                body.append(tr);
            }
        }
        head.append(header);
        table.append(head, body);
        const wrap = E('div', 'tablewrap');
        wrap.append(table);
        host.append(wrap);
    }
    if (result.notes.length) {
        const notes = E('ul', 'notes');
        for (const note of result.notes) notes.append(E('li', '', note));
        host.append(notes);
    }
    host.append(renderEvidence(refs, prefix));
}

function resultFor(names, fields, message, notes = []) {
    fields = [...new Set(fields)];
    return {
        message,
        fields,
        rows: names.map(name => {
            const product = data.products.find(item => item.Product === name);
            return {
                product: name,
                identity: source(name, 'Product'),
                cells: fields.map(field => ({
                    value: product[field] ?? null,
                    source: source(name, field)
                }))
            };
        }),
        notes: [...notes, 'Not listed means the value is unavailable in the extracted catalog.']
    };
}

function answerQuestion(question) {
    let text = question.toLowerCase().replace(/[–−]/g, '-');
    text = text.replace(/\b(one|two|three|four|five|six)\b/g, word => numberWords[word]);

    if (/\b(deliver\w*|shipping|ship|stock|availability|lead time|pricing|price|quote|cost|purchase)\b/.test(text)) {
        return resultFor([], [], 'The supplied catalog does not contain live inventory, pricing or delivery commitments. Contact Sales for current availability.');
    }

    const normalize = value => String(value).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    const normalizedQuestion = normalize(text);
    let names = data.products
        .map(product => product.Product)
        .filter(name => normalizedQuestion.includes(normalize(name)));

    if (normalizedQuestion.includes('agx orin')) {
        for (const capacity of ['32gb', '64gb']) {
            if (normalizedQuestion.replace(/\s/g, '').includes(capacity)) {
                const name = data.products.find(product => normalize(product.Product).includes(`agx orin ${capacity}`))?.Product;
                if (name && !names.includes(name)) names.push(name);
            }
        }
    }

    const comparing = /\b(compare|comparison|versus|vs)\b/.test(text);
    if (comparing) {
        if (names.length < 2) return resultFor([], [], 'Specify two or more product names to compare.');
        return resultFor(names, overview, 'Side-by-side comparison of the listed specifications.', [
            'Base and Super maxima are separate; TOPS and FP4 TFLOPS are not interchangeable. Missing values are not zero.'
        ]);
    }

    const filters = [];
    const fields = [];
    const addFilter = (field, predicate) => {
        filters.push(predicate);
        fields.push(field);
    };

    if (/\b(system[\s-]*on[\s-]*modules?|soms?)\b/.test(text)) {
        addFilter(DEVICE, product => product[DEVICE] === 'System-on-Module');
    }
    if (text.includes('jetson') && names.length === 0) {
        addFilter(PLATFORM, product => product[PLATFORM] === 'NVIDIA Jetson');
    }
    if (text.includes('igx') && names.length === 0) {
        addFilter(PLATFORM, product => product[PLATFORM] === 'NVIDIA IGX');
    }
    if (text.includes('fanless')) {
        addFilter('Cooling', product => String(product.Cooling || '').toLowerCase().includes('fanless'));
    }
    if (text.includes('railway') || text.includes('railroad')) {
        addFilter('Application Domains', product => String(product['Application Domains'] || '').toLowerCase().includes('railway'));
        fields.push('Certifications', 'Manufacturer');
    }
    if (/\b(eol|end of life|discontinued)\b/.test(text)) {
        addFilter(LIFE, product => product[LIFE] === 'EOL');
    }

    const ramMatch = text.match(/(?:at least|minimum(?: of)?|no less than|>=)\s*(\d+(?:\.\d+)?)\s*gb/);
    if (ramMatch) {
        const minimum = Number(ramMatch[1]);
        addFilter(RAM, product => typeof product[RAM] === 'number' && product[RAM] >= minimum);
    }

    const powerMatch = text.match(/(?:at most|maximum(?: of)?|up to|no more than|not more than|<=)\s*(\d+(?:\.\d+)?)\s*w|(\d+(?:\.\d+)?)\s*w\s*(?:or less|and below)/);
    if (powerMatch) {
        const maximum = Number(powerMatch[1] || powerMatch[2]);
        addFilter(POWER, product => typeof product[POWER] === 'number' && product[POWER] <= maximum);
        fields.push(SP_MAX, TOPS);
    }

    for (const [pattern, field] of [[/(\d+)\s*gmsl/, 'GMSL Camera Inputs'], [/(\d+)\s*poe/, 'PoE Port Count']]) {
        const match = text.match(pattern);
        if (match) {
            const minimum = Number(match[1]);
            addFilter(field, product => typeof product[field] === 'number' && product[field] >= minimum);
        }
    }

    if (/\bpoe\b/.test(text) && !fields.includes('PoE Port Count')) {
        addFilter('PoE', product => product.PoE === 'Yes');
    }

    const temperature = text.match(/(-?\d+)\s*(?:°\s*c)?\s*(?:to|through)\s*(-?\d+)\s*°?\s*c\b/);
    if (temperature) {
        const minimum = Number(temperature[1]);
        const maximum = Number(temperature[2]);
        addFilter(TMIN, product => typeof product[TMIN] === 'number' && product[TMIN] <= minimum);
        addFilter(TMAX, product => typeof product[TMAX] === 'number' && product[TMAX] >= maximum);
        fields.push('Operating Temp Condition');
    }

    if (/\b(memory|ram)\b/.test(text)) fields.push(RAM, 'Memory Type');
    if (/\b(performance|tops|ai performance)\b/.test(text)) fields.push(TOPS, SUPER, 'Max FP4 AI Performance (TFLOPS) [TFLOPS]', 'AI Performance Basis');
    if (/\b(base|super|power|watt\w*)\b/.test(text)) fields.push('Power Envelope min (W)', POWER, 'Power Envelope, Super mode min (W)', SP_MAX);

    if (filters.length) {
        const matches = data.products
            .filter(product => names.length === 0 || names.includes(product.Product))
            .filter(product => filters.every(filter => filter(product)))
            .map(product => product.Product);
        const notes = ['Applied the documented constraints; unknown values do not qualify.'];
        if (fields.includes(POWER)) notes.push('A base-mode power match does not imply a Super-mode match.');
        if (fields.includes(TMAX)) notes.push('Device operating temperature is not module junction or TTP temperature.');
        return resultFor(matches, [...fields, LIFE], `${matches.length} product${matches.length === 1 ? '' : 's'} matched the documented constraints.`, notes);
    }

    if (/\b(all products|list products)\b/.test(text)) {
        return resultFor(data.products.map(product => product.Product), [DEVICE, PLATFORM, RAM, LIFE], 'All catalog products.');
    }

    if (names.length) {
        const product = data.products.find(item => item.Product === names[0]);
        const productFields = data.fields.filter(field => field !== 'Product' && known(product[field]));
        return resultFor([names[0]], productFields, 'Product specification sheet. Unrecognized requests are not inferred.', [
            'See the listed fields and evidence; contact Applications Engineering for unlisted specifications.'
        ]);
    }

    return resultFor([], [], 'I could not map that question to a supported offline catalog query. Try an exact product name, comparison, numeric filter, EOL, or use Catalog Explorer.');
}

async function ask(question) {
    if (busy || !question.trim()) return;
    busy = true;
    $('send').disabled = true;
    $('clear').disabled = true;
    $('welcome').classList.add('hidden');
    $('messages').append(E('div', 'message user', question));
    $('question').value = '';
    const answer = E('div', 'message answer');
    $('messages').append(answer);
    answer.scrollIntoView({block: 'end'});
    try {
        renderResult(answerQuestion(question), answer);
    } catch (error) {
        answer.replaceChildren(E('p', 'error', error.message || 'Unable to query the local catalog.'));
    } finally {
        busy = false;
        $('send').disabled = false;
        $('clear').disabled = false;
        answer.scrollIntoView({block: 'start'});
    }
}

function initPrompts() {
    const labels = ['Specification lookup', 'Product comparison', 'Numeric filtering', 'Engineering recommendation', 'Commercial limits'];
    QUESTIONS.forEach((question, index) => {
        const button = E('button', 'prompt');
        button.append(E('b', '', labels[index]), E('span', '', question));
        button.onclick = () => ask(question);
        $('prompts').append(button);
    });
}

function explore() {
    const search = $('search').value.toLowerCase();
    const platform = $('platform').value;
    const ram = $('ram').value;
    const life = $('life').value;
    const products = data.products.filter(product =>
        [product.Product, product.Manufacturer, product['Compute Module Families'], product['Compute Modules']]
            .join(' ').toLowerCase().includes(search) &&
        (!platform || product[PLATFORM] === platform) &&
        (!ram || (typeof product[RAM] === 'number' && product[RAM] >= Number(ram))) &&
        (!life || (life === 'unknown' ? !known(product[LIFE]) : product[LIFE] === life))
    );
    $('exploreCount').textContent = `${products.length} of ${data.products.length} products · unknown RAM excluded when minimum is set`;
    $('productGrid').replaceChildren();
    $('detail').replaceChildren();
    for (const product of products) {
        const card = E('article', 'product');
        card.append(
            E('small', '', product[PLATFORM] || 'Platform not listed'),
            E('h3', '', product.Product),
            E('small', '', product.Manufacturer || product[DEVICE] || 'Type not listed')
        );
        const mini = E('div', 'mini');
        mini.append(
            E('span', '', known(product[RAM]) ? `${product[RAM]} GB RAM` : 'RAM not listed'),
            E('span', '', known(product[TOPS]) ? `${product[TOPS]} TOPS` : 'TOPS not listed'),
            E('span', '', product[LIFE] || 'Lifecycle not listed')
        );
        card.append(mini);
        const button = E('button', 'secondary', 'View specifications ↗');
        button.onclick = () => {
            const detail = E('div', 'detail');
            $('detail').replaceChildren(detail);
            const fields = data.fields.filter(field => field !== 'Product' && known(product[field]));
            renderVertical([product.Product], fields, detail);
            detail.scrollIntoView({block: 'start', behavior: 'smooth'});
        };
        card.append(button);
        $('productGrid').append(card);
    }
    if (!products.length) $('productGrid').append(E('div', 'empty', 'No documented matches. Try removing a filter.'));
}

function renderVertical(names, fields, host) {
    const prefix = `r${++serial}`;
    const refs = new Map();
    const table = E('table');
    const head = E('thead');
    const header = E('tr');
    header.append(E('th', '', 'Specification'));
    for (const name of names) header.append(E('th', '', name));
    head.append(header);
    table.append(head);
    const body = E('tbody');
    for (const field of fields) {
        const row = E('tr');
        row.append(E('td', '', field));
        for (const name of names) {
            const product = data.products.find(item => item.Product === name);
            row.append(cell(product[field], source(name, field), refs, prefix));
        }
        body.append(row);
    }
    table.append(body);
    const wrap = E('div', 'tablewrap');
    wrap.append(table);
    host.append(wrap, renderEvidence(refs, prefix));
}

function compare() {
    const first = $('compareA').value;
    const second = $('compareB').value;
    const host = $('compareResult');
    host.replaceChildren();
    if (first === second) {
        host.append(E('p', 'empty', 'Choose two different products.'));
        return;
    }
    const names = [first, second];
    const products = data.products.filter(product => names.includes(product.Product));
    const fields = ($('allFields').checked ? data.fields.filter(field => field !== 'Product') : overview)
        .filter(field => products.some(product => known(product[field])));
    const detail = E('div', 'detail');
    detail.append(E('p', 'muted', 'Base and Super modes, TOPS and FP4, and different power/temperature measures must be evaluated separately. Not listed ≠ zero.'));
    renderVertical(names, fields, detail);
    host.append(detail);
}

function tab(id) {
    for (const panel of document.querySelectorAll('.panel')) panel.classList.toggle('hidden', panel.id !== id);
    for (const button of document.querySelectorAll('.nav')) button.classList.toggle('active', button.dataset.tab === id);
}

async function start() {
    try {
        const response = await fetch('/catalog.json');
        if (!response.ok) throw new Error('Catalog unavailable');
        data = await response.json();
        for (const item of data.sources) lookup.set(JSON.stringify([item.Product, item.Field]), item);
        $('status').textContent = '● Catalog connected';
        $('sideCount').textContent = `${data.stats.products} products · ${data.stats.sources} sources`;
        for (const [label, value] of [
            ['Products', data.stats.products],
            ['Sourced values', data.stats.sources],
            ['Specification rows', data.stats.rows],
            ['Catalog fields', data.stats.fields]
        ]) {
            const metric = E('div', 'metric');
            metric.append(E('span', '', label), E('strong', '', value));
            $('stats').append(metric);
        }
        initPrompts();
        $('ai').disabled = true;
        $('aiHint').textContent = '(offline · static deployment)';
        for (const platform of new Set(data.products.map(product => product[PLATFORM]).filter(Boolean))) {
            $('platform').append(new Option(platform, platform));
        }
        for (const id of ['compareA', 'compareB']) {
            for (const product of data.products) $(id).append(new Option(product.Product, product.Product));
        }
        $('compareA').value = data.products.find(product => product.Product === 'Jetson AGX Orin 32GB')?.Product || data.products[0].Product;
        $('compareB').value = data.products.find(product => product.Product === 'Jetson AGX Orin 64GB')?.Product || data.products[1].Product;
        explore();
        compare();
    } catch (error) {
        $('status').textContent = 'Catalog connection failed';
        $('status').classList.add('error');
        $('messages').append(E('p', 'error', error.message));
    }
}

for (const button of document.querySelectorAll('.nav')) button.onclick = () => tab(button.dataset.tab);
$('askForm').onsubmit = event => {
    event.preventDefault();
    ask($('question').value);
};
$('question').onkeydown = event => {
    if (event.key === 'Enter' && !event.shiftKey) {
        event.preventDefault();
        ask($('question').value);
    }
};
$('clear').onclick = () => {
    for (const message of document.querySelectorAll('.message')) message.remove();
    $('welcome').classList.remove('hidden');
};
for (const id of ['search', 'platform', 'ram', 'life']) $(id).addEventListener('input', () => data && explore());
for (const id of ['compareA', 'compareB', 'allFields']) $(id).addEventListener('change', () => data && compare());
start();
