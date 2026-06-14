import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { api } from '../api';
import { Complaint, ComplaintMessage, ComplaintStatus, User } from '../types';

interface Props {
  user: User;
}

const statusSteps: ComplaintStatus[] = ['待受理', '处理中', '已回复'];

export default function TicketDetail({ user }: Props) {
  const { id } = useParams();
  const [ticket, setTicket] = useState<Complaint | null>(null);
  const [loading, setLoading] = useState(true);
  const [rating, setRating] = useState(0);
  const [hoverRating, setHoverRating] = useState(0);
  const [ratingLoading, setRatingLoading] = useState(false);
  const [newMessage, setNewMessage] = useState('');
  const [messageLoading, setMessageLoading] = useState(false);

  const loadTicket = async () => {
    if (!id) return;
    const data = await api.getComplaintDetail(Number(id));
    setTicket(data as Complaint);
    setLoading(false);
  };

  useEffect(() => { loadTicket(); }, [id]);

  const handleRate = async () => {
    if (!ticket || rating === 0) return;
    setRatingLoading(true);
    try {
      const updated = await api.rateComplaint(ticket.id, rating);
      setTicket(updated as Complaint);
      alert('评分成功！');
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : '评分失败');
    } finally {
      setRatingLoading(false);
    }
  };

  const handleAppendMessage = async () => {
    if (!ticket || !newMessage.trim()) return;
    setMessageLoading(true);
    try {
      const updated = await api.appendMessage(ticket.id, newMessage.trim());
      setTicket(updated as Complaint);
      setNewMessage('');
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : '留言失败');
    } finally {
      setMessageLoading(false);
    }
  };

  if (loading) return <div className="container"><p style={{ color: '#999' }}>加载中...</p></div>;
  if (!ticket) return <div className="container"><p>工单不存在</p></div>;

  const currentStep = statusSteps.indexOf(ticket.status);
  const messages = ticket.messages || [];

  const canReply = user.role === 'passenger'
    ? ticket.user_id === user.id
    : user.role === 'staff' || user.role === 'admin';

  return (
    <div className="container">
      <div className="card">
        <h2>工单详情 - {ticket.ticket_no}</h2>

        <div className="progress-bar">
          {statusSteps.map((step, i) => (
            <div key={step} style={{ display: 'contents' }}>
              <div className="progress-step">
                <div className={`progress-dot ${i < currentStep ? 'done' : i === currentStep ? 'current' : ''}`}>
                  {i < currentStep ? '✓' : i + 1}
                </div>
                <span className={i <= currentStep ? 'active' : ''}>{step}</span>
              </div>
              {i < statusSteps.length - 1 && (
                <div className={`progress-line ${i < currentStep ? 'done' : ''}`} />
              )}
            </div>
          ))}
        </div>

        <div style={{ marginBottom: 20 }}>
          <div className="detail-row">
            <span className="detail-label">投诉类型</span>
            <span className="detail-value"><span className="type-tag">{ticket.type}</span></span>
          </div>
          <div className="detail-row">
            <span className="detail-label">事发线路</span>
            <span className="detail-value">{ticket.route}</span>
          </div>
          <div className="detail-row">
            <span className="detail-label">事发站点</span>
            <span className="detail-value">{ticket.station}</span>
          </div>
          <div className="detail-row">
            <span className="detail-label">事发时间</span>
            <span className="detail-value">{ticket.incident_time}</span>
          </div>
          <div className="detail-row">
            <span className="detail-label">提交时间</span>
            <span className="detail-value">{ticket.created_at}</span>
          </div>
          <div className="detail-row">
            <span className="detail-label">当前状态</span>
            <span className="detail-value">
              <span className={`status-tag ${ticket.status === '待受理' ? 'status-pending' : ticket.status === '处理中' ? 'status-processing' : 'status-resolved'}`}>
                {ticket.status}
              </span>
            </span>
          </div>
        </div>

        <h3>对话记录</h3>

        <div className="message-thread">
          <div className="message-item message-passenger">
            <div className="message-header">
              <span className="message-avatar avatar-passenger">乘</span>
              <span className="message-author">{ticket.username || '乘客'}</span>
              <span className="message-time">{ticket.created_at}</span>
            </div>
            <div className="message-body">
              <p style={{ margin: 0, fontSize: 14, lineHeight: 1.8, whiteSpace: 'pre-wrap' }}>{ticket.description}</p>
            </div>
          </div>

          {messages.length === 0 && ticket.reply && (
            <div className="message-item message-staff">
              <div className="message-header">
                <span className="message-avatar avatar-staff">客</span>
                <span className="message-author">客服</span>
              </div>
              <div className="message-body">
                <p style={{ margin: 0, fontSize: 14, lineHeight: 1.8, whiteSpace: 'pre-wrap' }}>{ticket.reply}</p>
              </div>
            </div>
          )}

          {messages.map((msg: ComplaintMessage) => (
            <div key={msg.id} className={`message-item ${msg.role === 'passenger' ? 'message-passenger' : 'message-staff'}`}>
              <div className="message-header">
                <span className={`message-avatar ${msg.role === 'passenger' ? 'avatar-passenger' : 'avatar-staff'}`}>
                  {msg.role === 'passenger' ? '乘' : '客'}
                </span>
                <span className="message-author">
                  {msg.role === 'passenger' ? (msg.username || '乘客') : (msg.username ? `${msg.username}(客服)` : '客服')}
                </span>
                <span className="message-time">{msg.created_at}</span>
              </div>
              <div className="message-body">
                <p style={{ margin: 0, fontSize: 14, lineHeight: 1.8, whiteSpace: 'pre-wrap' }}>{msg.content}</p>
              </div>
            </div>
          ))}
        </div>

        {canReply && (
          <div className="reply-box" style={{ marginTop: 20, padding: 16, background: '#f6f8fa', borderRadius: 8, border: '1px solid #eaecef' }}>
            <h4 style={{ marginBottom: 12 }}>
              {user.role === 'passenger' ? '我要追问 / 补充' : '追加回复'}
            </h4>
            <textarea
              value={newMessage}
              onChange={e => setNewMessage(e.target.value)}
              placeholder={user.role === 'passenger'
                ? '对处理结果不满意？还有话要说？请在这里继续留言...'
                : '请输入回复内容...'}
              rows={4}
              style={{ width: '100%', padding: 10, borderRadius: 6, border: '1px solid #d9d9d9', fontSize: 14, resize: 'vertical', fontFamily: 'inherit' }}
            />
            <div style={{ marginTop: 10, display: 'flex', justifyContent: 'flex-end' }}>
              <button
                className="btn btn-primary"
                onClick={handleAppendMessage}
                disabled={!newMessage.trim() || messageLoading}
              >
                {messageLoading ? '发送中...' : user.role === 'passenger' ? '提交追问' : '发送回复'}
              </button>
            </div>
            {user.role === 'passenger' && (
              <p style={{ marginTop: 8, fontSize: 12, color: '#999', margin: '8px 0 0 0' }}>
                提交后工单将重新进入「处理中」状态，客服会尽快跟进
              </p>
            )}
          </div>
        )}

        {user.role === 'passenger' && ticket.status === '已回复' && !ticket.rating && (
          <div style={{ marginTop: 24, padding: 16, background: '#fffbe6', borderRadius: 8, border: '1px solid #ffe58f' }}>
            <h3 style={{ marginBottom: 12 }}>请对本次处理结果评分</h3>
            <div className="star-rating">
              {[1, 2, 3, 4, 5].map(i => (
                <span
                  key={i}
                  className={`star ${(hoverRating || rating) >= i ? 'active' : ''}`}
                  onClick={() => setRating(i)}
                  onMouseEnter={() => setHoverRating(i)}
                  onMouseLeave={() => setHoverRating(0)}
                >
                  &#9733;
                </span>
              ))}
            </div>
            <p style={{ marginTop: 8, fontSize: 13, color: '#999' }}>{rating > 0 ? `${rating} 分` : '点击星星评分'}</p>
            <button className="btn btn-primary" style={{ marginTop: 12 }} onClick={handleRate} disabled={rating === 0 || ratingLoading}>
              {ratingLoading ? '提交中...' : '提交评分'}
            </button>
          </div>
        )}

        {ticket.rating && (
          <div style={{ marginTop: 24, padding: 16, background: '#f6ffed', borderRadius: 8 }}>
            <p style={{ fontSize: 14, color: '#52c41a' }}>
              满意度评分：{[1, 2, 3, 4, 5].map(i => (
                <span key={i} style={{ color: i <= ticket.rating! ? '#faad14' : '#d9d9d9', fontSize: 20 }}>&#9733;</span>
              ))}
              <span style={{ marginLeft: 8, color: '#333' }}>{ticket.rating} / 5</span>
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
