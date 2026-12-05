const field = id => document.getElementById(id);
const job = field('job');
const status = field('status');
const report = field('report');
const replay = field('replay');
let reportUrl;
let configuration;
job.value = new URL(location.href).searchParams.get('experiment') || '';

async function request(path, options = {}) {
  const response = await fetch('/experiments' + path, {
    ...options,
    signal: AbortSignal.timeout(10000),
    headers: { Authorization: 'Bearer ' + field('credential').value, 'Content-Type': 'application/json' }
  });
  if (!response.ok) {
    const messages = {401:'Enter a valid service credential.',403:'An operator credential is required.',404:'Experiment not found.',422:'Check the experiment configuration.',429:'Experiment capacity reached. Try again shortly.'};
    throw new Error(messages[response.status] || 'The experiment service is unavailable.');
  }
  return response.json();
}

async function observe(id) {
  if (!/^[a-f0-9]{32}$/.test(id)) throw new Error('Enter a valid experiment ID.');
  job.value = id;
  history.replaceState(null, '', '?experiment=' + id);
  while (true) {
    const run = await request('/' + id);
    status.textContent = [run.status, run.stage].filter(Boolean).join(' · ');
    if (run.status === 'complete') {
      configuration = run.config;
      field('result').textContent = run.result.report;
      reportUrl = URL.createObjectURL(new Blob([run.result.report], {type:'text/markdown'}));
      report.href = reportUrl;
      report.hidden = false;
      return;
    }
    if (run.status === 'failed') throw new Error('Calculation failed. Reference ' + id);
    if (run.status === 'cancelled') return;
    await new Promise(resolve => setTimeout(resolve, 750));
  }
}

async function perform(action) {
  const buttons = [field('run'), field('restore'), replay];
  buttons.forEach(button => { button.disabled = true; });
  report.hidden = true;
  if (reportUrl) URL.revokeObjectURL(reportUrl);
  field('result').textContent = '';
  status.textContent = 'Contacting the experiment service…';
  try {
    await action();
  } catch (error) {
    status.textContent = error.message + (job.value ? ' Use Load experiment to reconnect.' : '');
  } finally {
    buttons.forEach(button => { button.disabled = false; });
    replay.disabled = !configuration;
  }
}

async function submit(config) {
  const run = await request('', {method:'POST', body:JSON.stringify(config)});
  await observe(run.id);
}
field('experiment').addEventListener('submit', event => {
  event.preventDefault();
  perform(() => submit({preset:field('preset').value, size:Number(field('size').value), seed:Number(field('seed').value)}));
});
field('restore').addEventListener('click', () => perform(() => observe(job.value.trim())));
replay.addEventListener('click', () => perform(() => submit(configuration)));

field('cancel').addEventListener('click', async () => {
  if (!/^[a-f0-9]{32}$/.test(job.value)) {
    status.textContent = 'Load an experiment before requesting cancellation.';
    return;
  }
  try {
    const run = await request('/' + job.value + '/cancel', {method:'POST'});
    status.textContent = run.status;
  } catch (error) {
    status.textContent = error.message;
  }
});
