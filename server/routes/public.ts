import { Router } from 'express';
import { IncidentModel, ReportModel, WorkOrderModel } from '../models/index.ts';

const router = Router();

router.get('/stats', async (_req, res) => {
  try {
    const now = new Date();
    const [totalReports, activeIncidents, resolvedIncidents, overdueWorkOrders, activeWorkOrders] =
      await Promise.all([
        ReportModel.countDocuments(),
        IncidentModel.countDocuments({ status: { $nin: ['RESOLVED', 'CLOSED'] } }),
        IncidentModel.countDocuments({ status: { $in: ['RESOLVED', 'CLOSED'] } }),
        WorkOrderModel.countDocuments({
          status: { $nin: ['APPROVED', 'CANCELLED'] },
          slaDueAt: { $lt: now },
        }),
        WorkOrderModel.countDocuments({
          status: { $nin: ['APPROVED', 'CANCELLED'] },
        }),
      ]);

    const totalOrders = activeWorkOrders + resolvedIncidents;
    const slaRate =
      totalOrders > 0
        ? Math.max(0, Math.round(((totalOrders - overdueWorkOrders) / totalOrders) * 100))
        : 100;

    res.json({
      totalReports,
      activeIncidents,
      resolvedIncidents,
      overdueWorkOrders,
      slaRate,
    });
  } catch {
    res.status(500).json({ error: 'Không thể tải số liệu hệ thống.' });
  }
});

router.get('/track', async (req, res) => {
  try {
    const code = typeof req.query.code === 'string' ? req.query.code.trim().toUpperCase() : '';
    if (!code || !/^PA-\d{4}-\d{3,6}$/.test(code)) {
      res.status(400).json({ error: 'Vui lòng nhập mã phản ánh hợp lệ (ví dụ: PA-2026-0001).' });
      return;
    }

    const report = await ReportModel.findOne({ reportCode: code })
      .select('reportCode title status categoryId areaId incidentId createdAt updatedAt')
      .populate('categoryId', 'name')
      .populate('areaId', 'name')
      .populate('incidentId', 'incidentCode status severity priority')
      .lean();

    if (!report) {
      res.status(404).json({ error: `Không tìm thấy phản ánh mang mã ${code}.` });
      return;
    }

    res.json({ report });
  } catch {
    res.status(500).json({ error: 'Không thể tra cứu phản ánh lúc này.' });
  }
});

export default router;
