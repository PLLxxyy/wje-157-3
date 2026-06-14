import { Router, Request, Response } from 'express';
import db from '../db';
import { authMiddleware, roleGuard } from '../auth';
import { Complaint, ComplaintMessage, ComplaintStatus, JwtPayload } from '../types';

const router = Router();

function generateTicketNo(): string {
  const now = new Date();
  const date = now.getFullYear().toString() +
    String(now.getMonth() + 1).padStart(2, '0') +
    String(now.getDate()).padStart(2, '0');
  const count = (db.prepare("SELECT COUNT(*) as cnt FROM complaints WHERE ticket_no LIKE ?").get(`BUS-${date}-%`) as { cnt: number }).cnt;
  return `BUS-${date}-${String(count + 1).padStart(3, '0')}`;
}

function getMessages(complaintId: number): ComplaintMessage[] {
  return db.prepare(`
    SELECT m.*, u.username
    FROM complaint_messages m
    JOIN users u ON m.user_id = u.id
    WHERE m.complaint_id = ?
    ORDER BY m.created_at ASC, m.id ASC
  `).all(complaintId) as ComplaintMessage[];
}

function attachMessages<T extends { id: number }>(row: T): T & { messages: ComplaintMessage[] } {
  return { ...row, messages: getMessages(row.id) };
}

router.post('/', authMiddleware, roleGuard('passenger'), (req: Request, res: Response) => {
  const user = (req as any).user as JwtPayload;
  const { type, description, route, station, incident_time } = req.body;

  if (!type || !description || !route || !station || !incident_time) {
    res.status(400).json({ error: '所有字段均为必填' });
    return;
  }

  const ticket_no = generateTicketNo();
  const result = db.prepare(`
    INSERT INTO complaints (ticket_no, user_id, type, description, route, station, incident_time)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(ticket_no, user.id, type, description, route, station, incident_time);

  const complaint = db.prepare('SELECT * FROM complaints WHERE id = ?').get(result.lastInsertRowid);
  res.status(201).json(complaint);
});

router.get('/my', authMiddleware, roleGuard('passenger'), (req: Request, res: Response) => {
  const user = (req as any).user as JwtPayload;
  const rows = db.prepare('SELECT * FROM complaints WHERE user_id = ? ORDER BY created_at DESC').all(user.id);
  const withMessages = (rows as { id: number }[]).map(attachMessages);
  res.json(withMessages);
});

router.get('/:id', authMiddleware, (req: Request, res: Response) => {
  const row = db.prepare(`
    SELECT c.*, u.username FROM complaints c JOIN users u ON c.user_id = u.id WHERE c.id = ?
  `).get(req.params.id);
  if (!row) {
    res.status(404).json({ error: '工单不存在' });
    return;
  }
  res.json(attachMessages(row as { id: number }));
});

router.get('/', authMiddleware, roleGuard('staff', 'admin'), (req: Request, res: Response) => {
  const { type, route, status } = req.query;
  let sql = 'SELECT c.*, u.username FROM complaints c JOIN users u ON c.user_id = u.id WHERE 1=1';
  const params: string[] = [];

  if (type && typeof type === 'string') {
    sql += ' AND c.type = ?';
    params.push(type);
  }
  if (route && typeof route === 'string') {
    sql += ' AND c.route = ?';
    params.push(route);
  }
  if (status && typeof status === 'string') {
    sql += ' AND c.status = ?';
    params.push(status);
  }

  sql += ' ORDER BY c.created_at DESC';
  const rows = db.prepare(sql).all(...params);
  const withMessages = (rows as { id: number }[]).map(attachMessages);
  res.json(withMessages);
});

router.put('/:id/process', authMiddleware, roleGuard('staff'), (req: Request, res: Response) => {
  const user = (req as any).user as JwtPayload;
  const { status, reply } = req.body;
  if (!status) {
    res.status(400).json({ error: '状态不能为空' });
    return;
  }
  const validStatuses: ComplaintStatus[] = ['待受理', '处理中', '已回复'];
  if (!validStatuses.includes(status)) {
    res.status(400).json({ error: '无效的状态值' });
    return;
  }

  const complaint = db.prepare('SELECT * FROM complaints WHERE id = ?').get(req.params.id) as Complaint | undefined;
  if (!complaint) {
    res.status(404).json({ error: '工单不存在' });
    return;
  }

  const newReply = reply || complaint.reply;

  db.prepare(`
    UPDATE complaints SET status = ?, reply = ?, updated_at = datetime('now','localtime') WHERE id = ?
  `).run(status, newReply, req.params.id);

  if (reply && reply.trim().length > 0) {
    db.prepare(`
      INSERT INTO complaint_messages (complaint_id, user_id, role, content)
      VALUES (?, ?, 'staff', ?)
    `).run(complaint.id, user.id, reply);
  }

  const updated = db.prepare('SELECT c.*, u.username FROM complaints c JOIN users u ON c.user_id = u.id WHERE c.id = ?').get(req.params.id);
  res.json(attachMessages(updated as { id: number }));
});

router.post('/:id/messages', authMiddleware, (req: Request, res: Response) => {
  const user = (req as any).user as JwtPayload;
  const { content } = req.body;

  if (!content || !content.trim()) {
    res.status(400).json({ error: '留言内容不能为空' });
    return;
  }

  const complaint = db.prepare('SELECT * FROM complaints WHERE id = ?').get(req.params.id) as Complaint | undefined;
  if (!complaint) {
    res.status(404).json({ error: '工单不存在' });
    return;
  }

  let role: 'passenger' | 'staff' = 'passenger';

  if (user.role === 'passenger') {
    if (complaint.user_id !== user.id) {
      res.status(403).json({ error: '只能在自己的工单下留言' });
      return;
    }
    role = 'passenger';
  } else if (user.role === 'staff' || user.role === 'admin') {
    role = 'staff';
  } else {
    res.status(403).json({ error: '无权留言' });
    return;
  }

  const tx = db.transaction(() => {
    db.prepare(`
      INSERT INTO complaint_messages (complaint_id, user_id, role, content)
      VALUES (?, ?, ?, ?)
    `).run(complaint.id, user.id, role, content.trim());

    if (role === 'passenger') {
      db.prepare(`
        UPDATE complaints SET status = '处理中', updated_at = datetime('now','localtime') WHERE id = ?
      `).run(complaint.id);
    } else {
      db.prepare(`
        UPDATE complaints SET reply = ?, updated_at = datetime('now','localtime') WHERE id = ?
      `).run(content.trim(), complaint.id);
    }
  });
  tx();

  const updated = db.prepare('SELECT c.*, u.username FROM complaints c JOIN users u ON c.user_id = u.id WHERE c.id = ?').get(req.params.id);
  res.json(attachMessages(updated as { id: number }));
});

router.put('/:id/rate', authMiddleware, roleGuard('passenger'), (req: Request, res: Response) => {
  const user = (req as any).user as JwtPayload;
  const { rating } = req.body;

  if (!rating || rating < 1 || rating > 5) {
    res.status(400).json({ error: '评分必须在 1-5 之间' });
    return;
  }

  const complaint = db.prepare('SELECT * FROM complaints WHERE id = ? AND user_id = ?').get(req.params.id, user.id) as Complaint | undefined;
  if (!complaint) {
    res.status(404).json({ error: '工单不存在' });
    return;
  }
  if (complaint.status !== '已回复') {
    res.status(400).json({ error: '只能对已回复的工单评分' });
    return;
  }

  db.prepare('UPDATE complaints SET rating = ? WHERE id = ?').run(rating, req.params.id);
  const updated = db.prepare('SELECT * FROM complaints WHERE id = ?').get(req.params.id);
  res.json(updated);
});

export default router;
