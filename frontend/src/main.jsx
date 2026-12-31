import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ArrowDownLeft, ArrowUpRight, Wallet, Upload, FileText, FileSpreadsheet,
  CalendarDays, ChevronDown, LayoutDashboard, RefreshCw } from 'lucide-react';
import '@fontsource-variable/manrope';
import './style.css';
import { money, post, upload, period } from './api';
import { Expenses, Assistant, Report } from './Insights';

function Metrics({ summary }) {
  const cards = [
    ['Revenue', summary.revenuePaise, ArrowDownLeft],
    ['Expenses', summary.expensesPaise, ArrowUpRight],
    ['Net profit', summary.netProfitPaise, Wallet],
  ];
  return <div className="metrics">{cards.map(([title,value,Icon]) =>
    <section className="panel metric" key={title}><h2><span><Icon/></span>{title}</h2>
      <strong>{money(value)}</strong>
    </section>)}</div>;
}

function MonthPicker({ value, change, disabled }) {
  const dropdown = useRef(null);
  const [draft, setDraft] = useState('');
  function pick(month) {
    if (!month) return;
    dropdown.current.open = false;
    change(month);
  }
  return <details ref={dropdown} onBlur={e => {
    if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open = false;
  }} onKeyDown={e => { if (e.key === 'Escape') dropdown.current.open = false; }}>
    <summary onClick={() => setDraft(value === 'all' ? '' : value)}><CalendarDays/>{period(value)}<ChevronDown/></summary>
    <div className="picker">
      <label>Reporting month<input type="month" min="0001-01" max="9999-12" value={draft}
        disabled={disabled} onChange={e => setDraft(e.target.value)} /></label>
      <button className="primary" disabled={disabled || !draft} onClick={() => pick(draft)}>Apply month</button>
      <button disabled={disabled} onClick={() => pick('all')}>All time</button>
    </div>
  </details>;
}

function App() {
  const [dataset, setDataset] = useState(null);
  const [month, setMonth] = useState('2026-12');
  const [data, setData] = useState(null);
  const [report, setReport] = useState(null);
  const [error, setError] = useState('');
  const [pending, setPending] = useState('upload');
  const fileInput = useRef(null);
  const busy = !!pending;

  async function load(file) {
    setPending('upload');
    setError('');
    try {
      const selected = file ? 'all' : '2026-12';
      let datasetId = !file && sessionStorage.getItem('sampleId');
      let result;
      if (datasetId) {
        try { result = await post('agent/summary', {datasetId, month: selected}); }
        catch (err) { if (err.status !== 404) throw err; }
      }
      if (!result) {
        ({datasetId} = await upload(file));
        if (!file) sessionStorage.setItem('sampleId', datasetId);
        result = await post('agent/summary', {datasetId, month: selected});
      }
      setDataset({datasetId, name: file?.name || 'sample.csv'});
      setMonth(selected);
      setData(result);
    } catch (err) { setError(err.message); }
    finally { setPending(''); }
  }

  useEffect(() => { load(); }, []);

  async function changeMonth(selected) {
    if (busy) return;
    setPending('month');
    setError('');
    setMonth(selected);
    setData(null);
    try {
      setData(await post('agent/summary', {datasetId: dataset.datasetId, month: selected}));
    } catch (err) { setError(err.message); }
    finally { setPending(''); }
  }

  return <>
    <header><div className="wrap bar">
      <div className="brand"><span className="logo"><i/><i/><i/></span>Ledgerly</div>
      <span className="demo">Synthetic demo data</span>
      <input type="file" hidden accept=".csv" ref={fileInput} aria-label="CSV file" onChange={e => {
        const file = e.target.files[0];
        e.target.value = '';
        if (file && !busy) load(file);
      }}/>
      <button className="primary" disabled={busy} onClick={() => fileInput.current.click()}><Upload/> Upload CSV</button>
    </div></header>
    <main className="wrap">
      <div className="heading">
        <div><h1>Financial overview</h1>
          {dataset && <div className="source"><FileSpreadsheet/><span>{dataset.name}</span>
            {data && <> · {data.summary.transactionCount} {data.summary.transactionCount === 1 ? 'transaction' : 'transactions'}</>}
          </div>}
        </div>
        <div className="actions">
          {dataset && <MonthPicker value={month} change={changeMonth} disabled={busy}/>}
          <button disabled={busy || !data} onClick={() => setReport(data)}><FileText/>View report</button>
        </div>
      </div>
      {error && <div className="error" role="alert">{error}
        {data && ' Still showing the previous dataset.'}
        {!data && dataset && <button disabled={busy} onClick={() => changeMonth('all')}>Show all time</button>}
        <button disabled={busy} onClick={() => load()}>Reload sample</button>
      </div>}
      {busy && pending !== 'chat' && <p role="status">{pending === 'upload' ? 'Loading transactions…' : 'Calculating summary…'}</p>}
      {data ? <>
        <Metrics summary={data.summary}/>
        <div className="panels">
          <Expenses summary={data.summary}/>
          <Assistant key={dataset.datasetId + month} datasetId={dataset.datasetId} summary={data.summary}
            pending={pending} setPending={setPending} showReport={setReport}/>
        </div>
      </> : !busy && <div className="panel blank"><LayoutDashboard/><h2>No results to display</h2>
        <p>Choose another period or upload a synthetic CSV.</p></div>}
      <footer><span>Synthetic CSV only · Up to 1 MiB · Data expires after 30 minutes</span>
        <button disabled={busy} onClick={() => load()}><RefreshCw/>Load sample CSV</button>
      </footer>
    </main>
    {report && <Report data={report} close={() => setReport(null)}/>}
  </>;
}

createRoot(document.getElementById('root')).render(<App/>);
