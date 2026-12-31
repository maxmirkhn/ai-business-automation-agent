import sample from '../../sample.csv?raw';

export async function post(path, payload) {
  const form = payload instanceof FormData;
  let response;
  try {
    response = await fetch('/api/' + path, {
      method: 'POST',
      headers: form ? {} : { 'Content-Type': 'application/json' },
      body: form ? payload : JSON.stringify(payload),
      signal: AbortSignal.timeout(25000),
    });
  } catch (error) {
    throw new Error(error.name === 'TimeoutError' ? 'Request timed out. Try again.' : 'Backend unavailable. Check the server and retry.');
  }
  const result = await response.json().catch(() => null);
  if (!result) throw new Error('Backend unavailable. Check the server and retry.');
  if (!response.ok) {
    const message = path === 'agent' && response.status === 503
      ? 'AI is unavailable. Use the quick questions or view your local report.'
      : result.error;
    throw Object.assign(new Error(message), { status: response.status });
  }
  return result;
}

export async function upload(file) {
  const form = new FormData();
  form.append('file', file || new File([sample], 'sample.csv', { type: 'text/csv' }));
  return post('upload', form);
}

export function money(paise) {
  const digits = String(Math.abs(paise)).padStart(3, '0');
  const whole = Number(digits.slice(0, -2)).toLocaleString('en-IN');
  const cents = digits.endsWith('00') ? '' : '.' + digits.slice(-2);
  return (paise < 0 ? '−' : '') + '₹' + whole + cents;
}

export function period(month) {
  if (month === 'all') return 'All time';
  return new Date(month + '-01T00:00:00').toLocaleString('en-US', { month: 'long', year: 'numeric' });
}
