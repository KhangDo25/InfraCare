import { Router } from 'express';
import mongoose from 'mongoose';
import {
  AreaModel,
  ExecutionUnitModel,
  IncidentModel,
  InfrastructureCategoryModel,
  InspectionModel,
  NotificationModel,
  ReportModel,
  WorkOrderModel,
} from '../models/index.ts';
import { authenticate, isValidObjectId, requireRoles } from '../middleware/auth.ts';

const router = Router();

router.get(
  '/dashboard/summary',
  authenticate,
  requireRoles('MANAGER', 'COORDINATOR'),
  async (req, res) => {
    try {
      const fromStr = typeof req.query.from === 'string' ? req.query.from : '';
      const toStr = typeof req.query.to === 'string' ? req.query.to : '';
      const areaId = typeof req.query.areaId === 'string' ? req.query.areaId : '';
      const categoryId = typeof req.query.categoryId === 'string' ? req.query.categoryId : '';

      const dateFilter: Record<string, Date> = {};
      if (fromStr) {
        const d = new Date(fromStr);
        if (!Number.isNaN(d.getTime())) dateFilter.$gte = d;
      }
      if (toStr) {
        const d = new Date(toStr);
        if (!Number.isNaN(d.getTime())) {
          d.setHours(23, 59, 59, 999);
          dateFilter.$lte = d;
        }
      }

      const reportMatch: Record<string, unknown> = {};
      const incidentMatch: Record<string, unknown> = {};
      if (Object.keys(dateFilter).length > 0) {
        reportMatch.createdAt = dateFilter;
        incidentMatch.createdAt = dateFilter;
      }
      if (isValidObjectId(areaId)) {
        const oid = new mongoose.Types.ObjectId(areaId);
        reportMatch.areaId = oid;
        incidentMatch.areaId = oid;
      }
      if (isValidObjectId(categoryId)) {
        const oid = new mongoose.Types.ObjectId(categoryId);
        reportMatch.categoryId = oid;
        incidentMatch.categoryId = oid;
      }

      // Find filtered incidentIds so WorkOrders & Inspections align with area/category/time filter
      const matchingIncidents = await IncidentModel.find(incidentMatch)
        .select('_id status severity priority slaDueAt resolvedAt closedAt createdAt areaId categoryId')
        .lean();
      const matchingIncidentIds = matchingIncidents.map((i) => i._id);

      const woMatch: Record<string, unknown> = {};
      const inspectionMatch: Record<string, unknown> = {};
      if (isValidObjectId(areaId) || isValidObjectId(categoryId) || Object.keys(dateFilter).length > 0) {
        woMatch.incidentId = { $in: matchingIncidentIds };
        inspectionMatch.incidentId = { $in: matchingIncidentIds };
      }

      const now = new Date();

      const [
        totalReports,
        reportsByStatusRaw,
        workOrders,
        inspections,
        units,
        areas,
        categories,
      ] = await Promise.all([
        ReportModel.countDocuments(reportMatch),
        ReportModel.aggregate([
          { $match: reportMatch },
          { $group: { _id: '$status', count: { $sum: 1 } } },
        ]),
        WorkOrderModel.find(woMatch)
          .select('workOrderCode title status priority executionUnitId slaDueAt completedAt approvedAt incidentId progressPercent')
          .populate('executionUnitId', 'name code')
          .populate('incidentId', 'incidentCode title')
          .lean(),
        InspectionModel.find(inspectionMatch).select('result').lean(),
        ExecutionUnitModel.find({ isActive: true }).select('name code').lean(),
        AreaModel.find().select('name district').lean(),
        InfrastructureCategoryModel.find().select('name code').lean(),
      ]);

      const incidentsByStatus: Record<string, number> = {};
      let overdueIncidentsCount = 0;
      for (const inc of matchingIncidents) {
        incidentsByStatus[inc.status] = (incidentsByStatus[inc.status] || 0) + 1;
        if (!['RESOLVED', 'CLOSED'].includes(inc.status) && inc.slaDueAt && new Date(inc.slaDueAt) < now) {
          overdueIncidentsCount += 1;
        }
      }

      const workOrdersByStatus: Record<string, number> = {};
      const overdueWorkOrders: Array<{
        _id: unknown;
        workOrderCode: string;
        title: string;
        status: string;
        priority: string;
        slaDueAt: Date;
        executionUnitName: string;
        incidentCode: string;
      }> = [];

      let slaEvaluatedCount = 0;
      let slaOnTimeCount = 0;

      for (const wo of workOrders) {
        workOrdersByStatus[wo.status] = (workOrdersByStatus[wo.status] || 0) + 1;
        const isDone = wo.status === 'APPROVED' || wo.status === 'CANCELLED';
        if (!isDone && wo.slaDueAt && new Date(wo.slaDueAt) < now) {
          overdueWorkOrders.push({
            _id: wo._id,
            workOrderCode: wo.workOrderCode,
            title: wo.title,
            status: wo.status,
            priority: wo.priority,
            slaDueAt: wo.slaDueAt,
            executionUnitName: (wo.executionUnitId as any)?.name || 'Chưa phân công',
            incidentCode: (wo.incidentId as any)?.incidentCode || '',
          });
        }
        if (wo.status !== 'CANCELLED' && wo.slaDueAt) {
          if (wo.completedAt) {
            slaEvaluatedCount += 1;
            if (new Date(wo.completedAt) <= new Date(wo.slaDueAt)) {
              slaOnTimeCount += 1;
            }
          } else if (new Date(wo.slaDueAt) < now) {
            slaEvaluatedCount += 1;
          }
        }
      }

      const totalInspections = inspections.length;
      const approvedInspections = inspections.filter((i) => i.result === 'APPROVED').length;
      const inspectionPassRate =
        totalInspections > 0 ? Math.round((approvedInspections / totalInspections) * 100) : 100;
      const slaComplianceRate =
        slaEvaluatedCount > 0 ? Math.round((slaOnTimeCount / slaEvaluatedCount) * 100) : 100;

      // Unit Performance
      const unitPerformance = units.map((unit) => {
        const unitWOs = workOrders.filter(
          (w) => String((w.executionUnitId as any)?._id || w.executionUnitId) === String(unit._id)
        );
        const approved = unitWOs.filter((w) => w.status === 'APPROVED').length;
        const rework = unitWOs.filter((w) => w.status === 'REWORK_REQUIRED').length;
        const overdue = unitWOs.filter(
          (w) => !['APPROVED', 'CANCELLED'].includes(w.status) && w.slaDueAt && new Date(w.slaDueAt) < now
        ).length;
        const active = unitWOs.filter((w) => !['APPROVED', 'CANCELLED'].includes(w.status)).length;
        return {
          unitId: String(unit._id),
          code: unit.code,
          name: unit.name,
          totalAssigned: unitWOs.length,
          activeCount: active,
          approvedCount: approved,
          reworkCount: rework,
          overdueCount: overdue,
        };
      });

      // Breakdown by Area & Category
      const areaBreakdown = areas.map((a) => {
        const list = matchingIncidents.filter((i) => String(i.areaId) === String(a._id));
        return {
          areaId: String(a._id),
          name: a.name,
          total: list.length,
          closed: list.filter((i) => i.status === 'CLOSED').length,
          open: list.filter((i) => i.status !== 'CLOSED').length,
        };
      });

      const categoryBreakdown = categories.map((c) => {
        const list = matchingIncidents.filter((i) => String(i.categoryId) === String(c._id));
        return {
          categoryId: String(c._id),
          name: c.name,
          total: list.length,
          closed: list.filter((i) => i.status === 'CLOSED').length,
          open: list.filter((i) => i.status !== 'CLOSED').length,
        };
      });

      res.json({
        kpis: {
          totalReports,
          totalIncidents: matchingIncidents.length,
          activeIncidents: matchingIncidents.filter((i) => i.status !== 'CLOSED').length,
          closedIncidents: matchingIncidents.filter((i) => i.status === 'CLOSED').length,
          totalWorkOrders: workOrders.length,
          overdueWorkOrdersCount: overdueWorkOrders.length,
          overdueIncidentsCount,
          slaComplianceRate,
          inspectionPassRate,
          totalInspections,
        },
        reportsByStatus: Object.fromEntries(reportsByStatusRaw.map((r) => [r._id, r.count])),
        incidentsByStatus,
        workOrdersByStatus,
        overdueWorkOrders,
        unitPerformance,
        areaBreakdown,
        categoryBreakdown,
      });
    } catch (err) {
      console.error('Dashboard summary error:', err);
      res.status(500).json({ error: 'Không thể tổng hợp số liệu thống kê từ cơ sở dữ liệu.' });
    }
  }
);

router.get('/notifications', authenticate, async (req, res) => {
  try {
    const notifications = await NotificationModel.find({
      recipientId: req.currentUser!._id,
    })
      .sort({ createdAt: -1 })
      .limit(30)
      .lean();
    res.json({ notifications });
  } catch {
    res.status(500).json({ error: 'Không thể tải thông báo.' });
  }
});

router.patch('/notifications/read-all', authenticate, async (req, res) => {
  await NotificationModel.updateMany(
    { recipientId: req.currentUser!._id, isRead: false },
    { $set: { isRead: true } }
  );
  res.json({ ok: true });
});

router.patch('/notifications/:id/read', authenticate, async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    res.status(400).json({ error: 'ID thông báo không hợp lệ.' });
    return;
  }
  await NotificationModel.updateOne(
    { _id: req.params.id, recipientId: req.currentUser!._id },
    { $set: { isRead: true } }
  );
  res.json({ ok: true });
});

export default router;
