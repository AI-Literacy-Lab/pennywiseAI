import { useState } from 'react';
import { Bot, Send, Sparkles } from 'lucide-react';

const API = 'http://localhost:3001/api';

type AssistantExpense = {
  amount: number;
  currency: string;
  description: string;
  expense_date: string;
  category_name: string;
};

type AssistantSummary = {
  total: number;
  count: number;
  average: number;
  byCategory: { name: string; total: number }[];
};

type Props = {
  expenses: AssistantExpense[];
  summary: AssistantSummary;
};

type Message = {
  role: 'user' | 'assistant';
  content: string;
};

const starterQuestions = [
  'What is my biggest spending category?',
  'How can I reduce my spending?',
];

export function AiAssistant({ expenses, summary }: Props) {
  const [question, setQuestion] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const ask = async (event?: React.FormEvent) => {
    event?.preventDefault();
    const trimmedQuestion = question.trim();
    if (!trimmedQuestion || loading) return;

    setMessages((current) => [...current, { role: 'user', content: trimmedQuestion }]);
    setQuestion('');
    setError('');
    setLoading(true);

    try {
      const response = await fetch(`${API}/ai/assistant`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: trimmedQuestion,
          context: { summary, expenses: expenses.slice(0, 40) },
        }),
      });
      const data = await response.json() as { answer?: string; error?: string };
      if (!response.ok || !data.answer) throw new Error(data.error || 'The assistant could not respond.');
      setMessages((current) => [...current, { role: 'assistant', content: data.answer! }]);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'The assistant is unavailable.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="card assistant-card" aria-labelledby="assistant-title">
      <div className="card-head">
        <div className="assistant-heading">
          <div className="assistant-icon"><Bot size={18} /></div>
          <div>
            <h2 id="assistant-title">Pennywise assistant</h2>
            <p className="muted">Ask about your spending. Answers stay local with Ollama.</p>
          </div>
        </div>
        <Sparkles size={19} color="#397c49" aria-hidden="true" />
      </div>
      {messages.length === 0 && (
        <div className="assistant-welcome">
          <p>Get a quick read on your expenses or ask for a practical saving idea.</p>
          <div className="assistant-prompts">
            {starterQuestions.map((prompt) => (
              <button key={prompt} type="button" className="prompt-chip" onClick={() => { setQuestion(prompt); }}>
                {prompt}
              </button>
            ))}
          </div>
        </div>
      )}
      {messages.length > 0 && (
        <div className="assistant-messages" aria-live="polite">
          {messages.map((message, index) => (
            <div className={`assistant-message ${message.role}`} key={`${message.role}-${index}`}>
              <span>{message.content}</span>
            </div>
          ))}
          {loading && <div className="assistant-message assistant"><span className="assistant-thinking">Thinking…</span></div>}
        </div>
      )}
      {error && <p className="converter-error" role="alert">{error}</p>}
      <form className="assistant-form" onSubmit={ask}>
        <input
          className="input"
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          placeholder="e.g. Where can I save this month?"
          aria-label="Ask Pennywise assistant"
          maxLength={500}
        />
        <button className="btn btn-primary" disabled={loading || !question.trim()}>
          <Send size={15} /> {loading ? 'Asking…' : 'Ask'}
        </button>
      </form>
    </section>
  );
}
