import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { Complaint, ComplaintMessage, ComplaintStatus, ComplaintType } from '../types';

const complaintTypes: ComplaintType[] = ['司机态度', '到站不准时', '车厢卫生', '站点设施损坏', '其他建议'];
const statusOptions: ComplaintStatus[] = ['待受理', '处理中', '已回复'];
const statusClass: Record<ComplaintStatus, string> = {
  '待受理': 'status-pending',
  '处理中': 'status-processing',
  '已回复': 'status-resolved',
};

export default function StaffDashboard() {
  const [tickets, setTickets] = useState<Complaint[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterType, setFilterType] = useState('');
  const [filterRoute, setFilterRoute] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [routes, setRoutes] = useState<string[]>([]);

  const [modal, setModal] = useState<Complaint | null>(null);
  const [replyText, setReplyText] = useState('');
  const [newStatus, setNewStatus] = useState<ComplaintStatus>('处理中');
  const [processLoading, setProcessLoading] = useState(false);
  const [appendLoading, setAppendLoading] = useState(false);
  const [appendText, setAppendText] = useState('');

  const loadTickets = async () => {
    setLoading(true);
    try {
      const data = await api.getAllComplaints({
        type: filterType || undefined,
        route: filterRoute || undefined,
        status: filterStatus || undefined,
      }) as Complaint[];
      setTickets(data);
      const allRoutes = [...new Set(data.map(t => t.route))];
      setRoutes(allRoutes);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadTickets(); }, [filterType, filterRoute, filterStatus]);

  const openModal = (ticket: Complaint) => {
    setModal(ticket);
    setReplyText(ticket.reply || '');
    setAppendText('');
    setNewStatus(ticket.status === '待受理' ? '处理中' : ticket.status);
  };

  const handleProcess = async () => {
    if (!modal) return;
    setProcessLoading(true);
    try {
      const updated = await api.processComplaint(modal.id, { status: newStatus, reply: replyText });
      setTickets(prev => prev.map(t => t.id === modal.id ? updated as Complaint : t));
      setModal(updated as Complaint);
      setReplyText((updated as Complaint).reply || '');
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : '操作失败');
    } finally {
      setProcessLoading(false);
    }
  };

  const handleAppend = async () => {
    if (!modal || !appendText.trim()) return;
    setAppendLoading(true);
    try {
      const updated = await api.appendMessage(modal.id, appendText.trim());
      setTickets(prev => prev.map(t => t.id === modal.id ? updated as Complaint : t));
      setModal(updated as Complaint);
      setAppendText('');
      setReplyText((updated as Complaint).reply || '');
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : '操作失败');
    } finally {
      setAppendLoading(false);
    }
  };

  return (
    <div className="container">
      <div className="card">
        <h2>客服工单处理</h2>

        <div className="filter-bar">
          <select value={filterType} onChange={e => setFilterType(e.target.value)}>
            <option value="">全部类型</option>
            {complaintTypes.map(t => <option key={t} value={t}>{t}</option>)}
          </select>
          <select value={filterRoute} onChange={e => setFilterRoute(e.target.value)}>
            <option value="">全部线路</option>
            {routes.map(r => <option key={r} value={r}>{r}</option>)}
          </select>
          <select value={filterStatus} onChange={e => setFilterStatus(e.target.value)}>
            <option value="">全部状态</option>
            {statusOptions.map(s => <option key={s} value={s}>{s}</option>)}
          </select>
          <span style={{ fontSize: 13, color: '#999' }}>共 {tickets.length} 条工单</span>
        </div>

        {loading ? (
          <p style={{ color: '#999' }}>加载中...</p>
        ) : tickets.length === 0 ? (
          <div className="empty-state">
            <div className="icon">&#128203;</div>
            <p>暂无工单</p>
          </div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>工单号</th>
                  <th>乘客</th>
                  <th>类型</th>
                  <th>线路</th>
                  <th>站点</th>
                  <th>状态</th>
                  <th>跟进</th>
                  <th>提交时间</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {tickets.map(t => {
                  const msgs = t.messages || [];
                  const passengerMsgs = msgs.filter(m => m.role === 'passenger');
                  const staffMsgs = msgs.filter(m => m.role === 'staff');
                  const hasNewFollowUp = passengerMsgs.length > staffMsgs.length;
                  const totalReplies = msgs.length;
                  return (
                    <tr key={t.id}>
                      <td style={{ fontFamily: 'monospace', fontSize: 13 }}>
                        <Link to={`/ticket/${t.id}`} style={{ color: '#1890ff', textDecoration: 'none' }}>
                          {t.ticket_no}
                        </Link>
                      </td>
                      <td>{t.username}</td>
                      <td><span className="type-tag">{t.type}</span></td>
                      <td>{t.route}</td>
                      <td>{t.station}</td>
                      <td>
                        <span className={`status-tag ${statusClass[t.status]}`}>{t.status}</span>
                      </td>
                      <td>
                        {totalReplies > 0 && (
                          <span style={{
                            display: 'inline-block',
                            padding: '2px 8px',
                            borderRadius: 10,
                            fontSize: 12,
                            background: hasNewFollowUp ? '#fff1f0' : '#e6f7ff',
                            color: hasNewFollowUp ? '#f5222d' : '#1890ff',
                            border: `1px solid ${hasNewFollowUp ? '#ffa39e' : '#91d5ff'}`,
                            fontWeight: hasNewFollowUp ? 600 : 400,
                          }}>
                            {totalReplies} 条{hasNewFollowUp && ' · 待跟进'}
                          </span>
                        )}
                      </td>
                      <td style={{ fontSize: 13 }}>{t.created_at}</td>
                      <td>
                        <button className="btn btn-primary btn-sm" onClick={() => openModal(t)}>
                          {t.status === '待受理' ? '受理' : '处理'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modal && (
        <div className="modal-overlay" onClick={() => setModal(null)}>
          <div className="modal modal-large" onClick={e => e.stopPropagation()}>
            <h3>处理工单 {modal.ticket_no}</h3>
            <div style={{ marginBottom: 16 }}>
              <p style={{ fontSize: 13, color: '#999', margin: '0 0 8px 0' }}>
                乘客：{modal.username} | 线路：{modal.route} | 站点：{modal.station} | 状态：
                <span className={`status-tag ${statusClass[modal.status]}`}>{modal.status}</span>
              </p>
            </div>

            <h4 style={{ marginBottom: 12, borderBottom: '1px solid #eee', paddingBottom: 8 }}>对话记录</h4>
            <div style={{
              maxHeight: 320,
              overflowY: 'auto',
              border: '1px solid #eee',
              borderRadius: 6,
              padding: 12,
              background: '#fafafa',
              marginBottom: 16,
            }}>
              <div style={{
                background: '#fff',
                borderRadius: 6,
                padding: 12,
                marginBottom: 10,
                borderLeft: '3px solid #52c41a',
              }}>
                <div style={{ fontSize: 12, color: '#666', marginBottom: 6 }}>
                  <strong>{modal.username || '乘客'}</strong>
                  <span style={{ marginLeft: 8 }}>{modal.created_at}</span>
                </div>
                <div style={{ fontSize: 14, lineHeight: 1.7, whiteSpace: 'pre-wrap' }}>{modal.description}</div>
              </div>

              {(modal.messages || []).length === 0 && modal.reply && (
                <div style={{
                  background: '#fff',
                  borderRadius: 6,
                  padding: 12,
                  marginBottom: 10,
                  borderLeft: '3px solid #1890ff',
                }}>
                  <div style={{ fontSize: 12, color: '#666', marginBottom: 6 }}>
                    <strong>客服</strong>
                  </div>
                  <div style={{ fontSize: 14, lineHeight: 1.7, whiteSpace: 'pre-wrap' }}>{modal.reply}</div>
                </div>
              )}

              {(modal.messages || []).map((msg: ComplaintMessage) => (
                <div key={msg.id} style={{
                  background: '#fff',
                  borderRadius: 6,
                  padding: 12,
                  marginBottom: 10,
                  borderLeft: `3px solid ${msg.role === 'passenger' ? '#52c41a' : '#1890ff'}`,
                }}>
                  <div style={{ fontSize: 12, color: '#666', marginBottom: 6 }}>
                    <strong>
                      {msg.role === 'passenger'
                        ? (msg.username || '乘客')
                        : (msg.username ? `${msg.username}(客服)` : '客服')}
                    </strong>
                    <span style={{ marginLeft: 8 }}>{msg.created_at}</span>
                  </div>
                  <div style={{ fontSize: 14, lineHeight: 1.7, whiteSpace: 'pre-wrap' }}>{msg.content}</div>
                </div>
              ))}
            </div>

            <div className="form-group">
              <label>处理状态</label>
              <select value={newStatus} onChange={e => setNewStatus(e.target.value as ComplaintStatus)}>
                {statusOptions.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label>处理意见（将覆盖原回复内容并写入对话）</label>
              <textarea value={replyText} onChange={e => setReplyText(e.target.value)} placeholder="请填写处理意见..." rows={3} />
            </div>

            <div style={{
              marginTop: 16,
              padding: 12,
              background: '#f6f8fa',
              borderRadius: 6,
              border: '1px dashed #d9d9d9',
            }}>
              <label style={{ display: 'block', fontWeight: 600, marginBottom: 8 }}>
                追加回复（新写入一条对话消息，不覆盖原回复）
              </label>
              <textarea
                value={appendText}
                onChange={e => setAppendText(e.target.value)}
                placeholder="乘客追问后，可在此处追加回复内容..."
                rows={3}
                style={{ width: '100%', padding: 8, borderRadius: 4, border: '1px solid #d9d9d9', fontSize: 14, resize: 'vertical', fontFamily: 'inherit' }}
              />
              <div style={{ marginTop: 8, display: 'flex', justifyContent: 'flex-end' }}>
                <button
                  className="btn"
                  style={{ background: '#e6f7ff', color: '#1890ff', borderColor: '#91d5ff' }}
                  onClick={handleAppend}
                  disabled={!appendText.trim() || appendLoading}
                >
                  {appendLoading ? '发送中...' : '追加回复'}
                </button>
              </div>
            </div>

            <div className="modal-actions">
              <button className="btn" style={{ background: '#f0f0f0' }} onClick={() => setModal(null)}>关闭</button>
              <button className="btn btn-primary" onClick={handleProcess} disabled={processLoading}>
                {processLoading ? '提交中...' : '提交处理'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
