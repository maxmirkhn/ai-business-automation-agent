import React, { useRef, useState, useEffect } from 'react';
import { Sparkles, ArrowUpRight, ArrowUp, FileText, ChartPie } from 'lucide-react';
import { money, period, post } from './api';

const colors = ['#0c8875','#f6b85d','#8275ce','#639ed9','#da786b','#5098a0'];

export function Expenses({ summary }) {
  const { expensesByCategory: items, expensesPaise: total } = summary;
  const slices = items.slice(0, 5);
  if (items.length > 5) slices.push({ category: 'Other categories',
    amountPaise: total - slices.reduce((sum, item) => sum + item.amountPaise, 0) });
  let angle = 0;
  const stops = total === 0 ? [] : slices.map(({amountPaise}, i) => {
    const start = angle;
    angle += amountPaise / total * 360;
    const gap = slices.length > 1 ? Math.min(1.5, (angle - start)/4) : 0;
    return colors[i] + ' ' + start + 'deg ' + (angle-gap) + 'deg, white ' + (angle-gap) + 'deg ' + angle + 'deg';
  });
  return <section className="panel expenses">
    <h2><ChartPie/> Expense breakdown</h2>
    {!total ? <p className="blank">No spending in this period.</p> : <div className="breakdown">
      <div className="ring" aria-hidden="true" style={{ background: 'conic-gradient(' + stops.join(',') + ')' }}>
        <div><strong className={money(total).length > 11 ? 'compact' : ''}>{money(total)}</strong><span>Total expenses</span></div>
      </div>
      <div className="legend">{slices.map(({category, amountPaise}, i) =>
        <div key={i}><i style={{background: colors[i]}}/><span>{category}</span>
          <b>{money(amountPaise)}</b><small>{(amountPaise / total * 100).toFixed(1)}%</small>
        </div>)}</div>
    </div>}
  </section>;
}

export function Assistant({ datasetId, summary, pending, setPending, showReport }) {
  const [messages, setMessages] = useState([]);
  const [question, setQuestion] = useState('');
  const log = useRef(null);
  useEffect(() => { log.current.scrollTop = log.current.scrollHeight; }, [messages, pending]);
  const largest = summary.highestExpense;
  const quick = [
    ['What was my net profit?', 'Net profit for ' + period(summary.month) + ' was ' + money(summary.netProfitPaise) + '.'],
    ['Where did I spend the most?', largest ? largest.category + ' led expenses at ' + money(largest.amountPaise) + '.' : 'No expenses recorded.'],
  ];

  async function send(event) {
    event.preventDefault();
    const text = question.trim();
    if (!text || pending) return;
    setQuestion('');
    setPending('chat');
    setMessages(old => [...old, { text }]);
    try {
      const response = await post('agent', { datasetId, question: text });
      setMessages(old => [...old, { ...response, reply: response.answer }]);
    } catch (error) {
      setMessages(old => [...old, { reply: error.message, error: true }]);
    } finally { setPending(''); }
  }

  return <section className="panel assistant">
    <h2><span className="star"><Sparkles/></span> Finance assistant</h2>
    <div ref={log} className="log" role="log" aria-label="Conversation">
      {!messages.length && <p>Explore your numbers with a quick question or ask AI about a specific month.</p>}
      {messages.map((m,i) => <React.Fragment key={i}>
        {m.text && <div className="user">{m.text}</div>}
        {m.reply && <div className={m.error ? 'error' : 'answer'}>{m.reply}
          {m.summary && <small>{m.tool} · {period(m.summary.month)}<br/>
            Revenue {money(m.summary.revenuePaise)} · Expenses {money(m.summary.expensesPaise)} · Profit {money(m.summary.netProfitPaise)}</small>}
          {m.report && <button onClick={() => showReport(m)}>Open report</button>}
        </div>}
      </React.Fragment>)}
      {pending === 'chat' && <p>Waiting for AI…</p>}
    </div>
    <div className="quick">{quick.map(([text,reply]) =>
      <button key={text} disabled={!!pending} onClick={() => setMessages([...messages,{ text, reply }])}>{text}<ArrowUpRight/></button>)}
    </div>
    <form onSubmit={send}>
      <input aria-label="Ask AI" placeholder="Ask AI about your finances…" value={question} maxLength={1000}
        onChange={e => setQuestion(e.target.value)} />
      <button className="primary" aria-label="Send question" disabled={!!pending || !question.trim()}><ArrowUp/></button>
    </form>
    <small>When enabled, AI receives your question, totals and top expense categories. Verify answers against the report.</small>
  </section>;
}

export function Report({ data, close }) {
  const dialog = useRef(null);
  useEffect(() => { dialog.current.showModal(); }, []);
  const month = data.summary.month;
  return <dialog ref={dialog} onClose={close} aria-label="Financial report">
    <h2><FileText/> {period(month)} report</h2>
    <pre>{data.report}</pre>
    <div className="actions">
      <button onClick={() => dialog.current.close()}>Close</button>
      <a className="primary" href={'data:text/plain;charset=utf-8,' + encodeURIComponent(data.report)}
        download={'report-' + month + '.txt'}>Download TXT</a>
    </div>
  </dialog>;
}
