import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ensureDbConnected, closeDbConnection } from './db.ts';
import {
  AreaModel,
  AssetModel,
  AssignmentModel,
  AttachmentModel,
  AuditLogModel,
  ExecutionUnitModel,
  IncidentModel,
  InfrastructureCategoryModel,
  InspectionModel,
  NotificationModel,
  PermissionModel,
  ReportModel,
  RoleModel,
  SLAModel,
  UserModel,
  WorkLogModel,
  WorkOrderModel,
} from './models/index.ts';
import { hashPassword } from './utils/crypto.ts';

function ensureSeedEvidenceFiles(): void {
  const uploadDir = path.resolve(process.cwd(), 'uploads');
  fs.mkdirSync(uploadDir, { recursive: true });

  const files: Record<string, string> = {
    'seed-road-before.svg': `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400" viewBox="0 0 640 400"><rect width="640" height="400" fill="#1e293b"/><rect x="0" y="235" width="640" height="165" fill="#334155"/><ellipse cx="320" cy="310" rx="115" ry="42" fill="#0f172a" stroke="#f59e0b" stroke-width="4"/><text x="32" y="48" fill="#f8fafc" font-family="sans-serif" font-size="22" font-weight="bold">HIỆN TRƯỜNG ĐÀ NẴNG: TRƯỚC XỬ LÝ</text><text x="32" y="80" fill="#cbd5e1" font-family="sans-serif" font-size="16">Sụt lún mặt đường 1.8m x 1.2m tại đường Bạch Đằng, Hải Châu</text></svg>`,
    'seed-road-during.svg': `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400" viewBox="0 0 640 400"><rect width="640" height="400" fill="#0f172a"/><rect x="0" y="235" width="640" height="165" fill="#334155"/><rect x="200" y="265" width="240" height="80" rx="8" fill="#f59e0b" opacity="0.85"/><text x="32" y="48" fill="#f8fafc" font-family="sans-serif" font-size="22" font-weight="bold">HIỆN TRƯỜNG ĐÀ NẴNG: TRONG KHI XỬ LÝ</text><text x="32" y="80" fill="#cbd5e1" font-family="sans-serif" font-size="16">Rào chắn an toàn, cào bóc lớp hư hỏng và lu lèn đá dăm</text></svg>`,
    'seed-road-after.svg': `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400" viewBox="0 0 640 400"><rect width="640" height="400" fill="#0b1120"/><rect x="0" y="235" width="640" height="165" fill="#1e293b"/><line x1="0" y1="315" x2="640" y2="315" stroke="#f8fafc" stroke-width="5" stroke-dasharray="36 24"/><rect x="205" y="268" width="230" height="74" rx="4" fill="#0f172a" stroke="#10b981" stroke-width="3"/><text x="32" y="48" fill="#f8fafc" font-family="sans-serif" font-size="22" font-weight="bold">HIỆN TRƯỜNG ĐÀ NẴNG: SAU XỬ LÝ</text><text x="32" y="80" fill="#6ee7b7" font-family="sans-serif" font-size="16">Thảm bê tông nhựa nóng hoàn trả êm thuận, thu dọn mặt bằng</text></svg>`,
    'seed-light-before.svg': `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400" viewBox="0 0 640 400"><rect width="640" height="400" fill="#090d16"/><rect x="305" y="130" width="16" height="230" fill="#475569"/><circle cx="313" cy="128" r="24" fill="#334155" stroke="#f43f5e" stroke-width="3"/><text x="32" y="48" fill="#f8fafc" font-family="sans-serif" font-size="22" font-weight="bold">CHIẾU SÁNG ĐÔ THỊ: TRƯỚC XỬ LÝ</text><text x="32" y="80" fill="#fda4af" font-family="sans-serif" font-size="16">Cụm đèn LED ngã tư Điện Biên Phủ – Hà Huy Tập mất pha</text></svg>`,
  };

  for (const [name, svg] of Object.entries(files)) {
    const filePath = path.join(uploadDir, name);
    if (!fs.existsSync(filePath)) {
      fs.writeFileSync(filePath, svg, 'utf8');
    }
  }
}

export async function seedDatabaseIfEmpty(): Promise<void> {
  const existingUsers = await UserModel.countDocuments();
  if (existingUsers > 0) {
    console.log(`[InfraCare] Seed skipped: ${existingUsers} users already exist`);
    return;
  }

  ensureSeedEvidenceFiles();

  const permissionsData = [
    { code: 'REPORT_CREATE', module: 'Quản lý Report', name: 'Gửi phản ánh hạ tầng' },
    { code: 'REPORT_SUPPLEMENT', module: 'Quản lý Report', name: 'Bổ sung thông tin phản ánh' },
    { code: 'REPORT_REVIEW', module: 'Quản lý Report', name: 'Kiểm tra, từ chối, lọc trùng Report' },
    { code: 'INCIDENT_MANAGE', module: 'Quản lý Incident', name: 'Xác minh, gộp Report, đóng Incident' },
    { code: 'WORKORDER_ASSIGN', module: 'Quản lý Work Order', name: 'Tạo và giao Work Order' },
    { code: 'WORKORDER_EXECUTE', module: 'Tiến độ & WorkLog', name: 'Nhận việc, ghi WorkLog, tải ảnh hiện trường' },
    { code: 'INSPECTION_DECIDE', module: 'Giám sát & Nghiệm thu', name: 'Nghiệm thu hoặc yêu cầu làm lại' },
    { code: 'DASHBOARD_VIEW', module: 'Dashboard & Báo cáo', name: 'Xem báo cáo tổng hợp và SLA' },
    { code: 'SYSTEM_ADMIN', module: 'Quản trị hệ thống', name: 'Quản trị tài khoản, danh mục, AuditLog' },
  ];
  await PermissionModel.insertMany(permissionsData);

  const rolesData = [
    {
      code: 'CITIZEN',
      name: 'Người dân',
      description: 'Gửi phản ánh, theo dõi tiến độ và bổ sung thông tin phản ánh của mình.',
      permissionCodes: ['REPORT_CREATE', 'REPORT_SUPPLEMENT'],
    },
    {
      code: 'RECEPTION_STAFF',
      name: 'Nhân viên tiếp nhận',
      description: 'Tiếp nhận, kiểm tra, phân loại, lọc trùng và xác nhận Report hợp lệ.',
      permissionCodes: ['REPORT_REVIEW'],
    },
    {
      code: 'COORDINATOR',
      name: 'Điều phối viên',
      description: 'Xác minh sự cố, gộp Report thành Incident, tạo Work Order, đặt SLA và đóng hồ sơ.',
      permissionCodes: ['INCIDENT_MANAGE', 'WORKORDER_ASSIGN', 'DASHBOARD_VIEW'],
    },
    {
      code: 'EXECUTION_UNIT',
      name: 'Đơn vị xử lý',
      description: 'Nhận Work Order, thi công, ghi WorkLog và cập nhật ảnh trước/trong/sau.',
      permissionCodes: ['WORKORDER_EXECUTE'],
    },
    {
      code: 'INSPECTOR',
      name: 'Cán bộ giám sát',
      description: 'Kiểm tra ảnh hiện trường, nhật ký WorkLog và nghiệm thu Work Order.',
      permissionCodes: ['INSPECTION_DECIDE'],
    },
    {
      code: 'MANAGER',
      name: 'Lãnh đạo / Quản lý',
      description: 'Giám sát Dashboard, thống kê SLA, hiệu suất đơn vị ở chế độ chỉ đọc.',
      permissionCodes: ['DASHBOARD_VIEW'],
    },
    {
      code: 'ADMIN',
      name: 'Quản trị viên',
      description: 'Quản trị tài khoản, phân quyền, danh mục hạ tầng, khu vực và AuditLog.',
      permissionCodes: ['SYSTEM_ADMIN'],
    },
  ];
  await RoleModel.insertMany(rolesData);

  // 9 loại hạ tầng đô thị chuẩn
  const categories = await InfrastructureCategoryModel.insertMany([
    { code: 'CAT-ROAD', name: 'Đường giao thông', description: 'Ổ gà, sụt lún, nứt vỡ mặt đường nhựa và bê tông', defaultSlaHours: 24 },
    { code: 'CAT-SIDEWALK', name: 'Vỉa hè & Bó vỉa', description: 'Bong tróc gạch lát vỉa hè, sụp bó vỉa, lối đi người khuyết tật', defaultSlaHours: 48 },
    { code: 'CAT-BRIDGE', name: 'Cầu & Hầm chui', description: 'Khe co giãn cầu, lan can, mặt cầu vượt sông Hàn và hầm chui', defaultSlaHours: 12 },
    { code: 'CAT-DRAIN', name: 'Thoát nước & Hố ga', description: 'Ngập úng cục bộ, tắc nghẽn cống thoát nước, mất nắp hố ga', defaultSlaHours: 12 },
    { code: 'CAT-LIGHT', name: 'Chiếu sáng công cộng', description: 'Đèn đường tắt, mất pha, chập tủ điện chiếu sáng đô thị', defaultSlaHours: 24 },
    { code: 'CAT-TREE', name: 'Cây xanh đô thị', description: 'Cây xanh gãy đổ, cành lớn che khuất tầm nhìn hoặc vướng dây cáp', defaultSlaHours: 16 },
    { code: 'CAT-SIGN', name: 'Biển báo & Vạch kẻ đường', description: 'Ngã đổ biển báo giao thông, mờ vạch sơn phân làn', defaultSlaHours: 24 },
    { code: 'CAT-SIGNAL', name: 'Đèn tín hiệu giao thông', description: 'Hư hỏng pha đèn xanh/đỏ, lỗi bộ điều khiển tại nút giao', defaultSlaHours: 8 },
    { code: 'CAT-PUBLIC', name: 'Công trình công cộng', description: 'Ghế đá công viên, thiết bị thể dục ngoài trời, nhà vệ sinh công cộng', defaultSlaHours: 72 },
  ]);

  // 4 khu vực tại Đà Nẵng
  const areas = await AreaModel.insertMany([
    { code: 'AREA-HC', name: 'Quận Hải Châu - Trung tâm', district: 'Quận Hải Châu', ward: 'Phường Thạch Thang' },
    { code: 'AREA-TK', name: 'Quận Thanh Khê', district: 'Quận Thanh Khê', ward: 'Phường Tân Chính' },
    { code: 'AREA-ST', name: 'Quận Sơn Trà', district: 'Quận Sơn Trà', ward: 'Phường An Hải Bắc' },
    { code: 'AREA-NHS', name: 'Quận Ngũ Hành Sơn', district: 'Quận Ngũ Hành Sơn', ward: 'Phường Mỹ An' },
  ]);

  // 4 đơn vị xử lý chuyên trách tại Đà Nẵng
  const executionUnits = await ExecutionUnitModel.insertMany([
    {
      code: 'UNIT-ROAD-01',
      name: 'Đội Sửa chữa Đường bộ & Cầu đường Đà Nẵng',
      specialtyCategoryIds: [categories[0]._id, categories[1]._id, categories[2]._id],
      contactPhone: '0236-3822-1101',
      contactEmail: 'duongbo@infracare.vn',
      address: '124 Ông Ích Khiêm, Hải Châu, Đà Nẵng',
    },
    {
      code: 'UNIT-LIGHT-02',
      name: 'Đơn vị Chiếu sáng & Tín hiệu Đô thị Đà Nẵng',
      specialtyCategoryIds: [categories[4]._id, categories[6]._id, categories[7]._id],
      contactPhone: '0236-3822-2202',
      contactEmail: 'chieusang@infracare.vn',
      address: '38 Lý Tự Trọng, Hải Châu, Đà Nẵng',
    },
    {
      code: 'UNIT-DRAIN-03',
      name: 'Công ty Thoát nước & Xử lý Nước thải Đà Nẵng',
      specialtyCategoryIds: [categories[3]._id],
      contactPhone: '0236-3822-3303',
      contactEmail: 'thoatnuoc@infracare.vn',
      address: '102 Điện Biên Phủ, Thanh Khê, Đà Nẵng',
    },
    {
      code: 'UNIT-TREE-04',
      name: 'Công ty Công viên – Cây xanh Đà Nẵng',
      specialtyCategoryIds: [categories[5]._id, categories[8]._id],
      contactPhone: '0236-3822-4404',
      contactEmail: 'cayxanh@infracare.vn',
      address: '215 Nguyễn Hữu Thọ, Hải Châu, Đà Nẵng',
    },
  ]);

  // Tài sản hạ tầng tại Đà Nẵng
  await AssetModel.insertMany([
    {
      code: 'TS-BD-01',
      name: 'Tuyến đường Bạch Đằng ven sông Hàn',
      categoryId: categories[0]._id,
      areaId: areas[0]._id,
      locationText: 'Đường Bạch Đằng, Quận Hải Châu, Đà Nẵng',
      location: { address: 'Đường Bạch Đằng, Quận Hải Châu, Đà Nẵng', lat: 16.068, lng: 108.2249 },
      status: 'DEGRADED',
    },
    {
      code: 'TS-DBP-12',
      name: 'Cụm chiếu sáng nút giao Điện Biên Phủ – Hà Huy Tập',
      categoryId: categories[4]._id,
      areaId: areas[1]._id,
      locationText: 'Ngã tư Điện Biên Phủ – Hà Huy Tập, Thanh Khê, Đà Nẵng',
      location: { address: 'Ngã tư Điện Biên Phủ – Hà Huy Tập, Thanh Khê', lat: 16.0659, lng: 108.1874 },
      status: 'UNDER_MAINTENANCE',
    },
    {
      code: 'TS-VNG-08',
      name: 'Hệ thống thoát nước tuyến biển Võ Nguyên Giáp',
      categoryId: categories[3]._id,
      areaId: areas[2]._id,
      locationText: 'Công viên Biển Đông – Võ Nguyên Giáp, Sơn Trà, Đà Nẵng',
      location: { address: 'Võ Nguyên Giáp, Sơn Trà, Đà Nẵng', lat: 16.0663, lng: 108.2458 },
      status: 'OPERATIONAL',
    },
    {
      code: 'TS-LVH-04',
      name: 'Cụm đèn tín hiệu ngã tư Lê Văn Hiến – Hồ Xuân Hương',
      categoryId: categories[7]._id,
      areaId: areas[3]._id,
      locationText: 'Ngã tư Lê Văn Hiến – Hồ Xuân Hương, Ngũ Hành Sơn, Đà Nẵng',
      location: { address: 'Ngã tư Lê Văn Hiến – Hồ Xuân Hương, Ngũ Hành Sơn', lat: 16.0268, lng: 108.2421 },
      status: 'OPERATIONAL',
    },
  ]);

  // 4 mức quy tắc SLA
  const slas = await SLAModel.insertMany([
    { code: 'SLA-URGENT', name: 'Khẩn cấp - Nguy cơ mất an toàn cao', severity: 'CRITICAL', priority: 'URGENT', responseHours: 2, resolutionHours: 8 },
    { code: 'SLA-HIGH', name: 'Ưu tiên cao - Tuyến giao thông chính', severity: 'HIGH', priority: 'HIGH', responseHours: 4, resolutionHours: 24 },
    { code: 'SLA-NORMAL', name: 'Tiêu chuẩn - Hạ tầng dân sinh', severity: 'MEDIUM', priority: 'NORMAL', responseHours: 12, resolutionHours: 48 },
    { code: 'SLA-LOW', name: 'Mức thấp - Bảo trì định kỳ', severity: 'LOW', priority: 'LOW', responseHours: 24, resolutionHours: 72 },
  ]);

  const defaultPass = process.env.SEED_DEFAULT_PASSWORD?.trim() || 'InfraCare@2026';
  const pwHash = hashPassword(defaultPass);

  // 8 tài khoản mẫu cho toàn bộ 7 vai trò
  const users = await UserModel.insertMany([
    { fullName: 'Nguyễn Minh An', email: 'citizen@infracare.vn', phone: '0905100001', passwordHash: pwHash, roleCode: 'CITIZEN', status: 'ACTIVE', isActive: true },
    { fullName: 'Trần Thị Thu Hà', email: 'reception@infracare.vn', phone: '0905100002', passwordHash: pwHash, roleCode: 'RECEPTION_STAFF', status: 'ACTIVE', isActive: true },
    { fullName: 'Lê Hoàng Nam', email: 'coordinator@infracare.vn', phone: '0905100003', passwordHash: pwHash, roleCode: 'COORDINATOR', status: 'ACTIVE', isActive: true },
    { fullName: 'Phạm Quốc Bảo (Đội Đường bộ)', email: 'contractor@infracare.vn', phone: '0905100004', passwordHash: pwHash, roleCode: 'EXECUTION_UNIT', executionUnitId: executionUnits[0]._id, status: 'ACTIVE', isActive: true },
    { fullName: 'Đỗ Thanh Tùng (Chiếu sáng Đô thị)', email: 'contractor2@infracare.vn', phone: '0905100008', passwordHash: pwHash, roleCode: 'EXECUTION_UNIT', executionUnitId: executionUnits[1]._id, status: 'ACTIVE', isActive: true },
    { fullName: 'Võ Văn Hùng', email: 'inspector@infracare.vn', phone: '0905100005', passwordHash: pwHash, roleCode: 'INSPECTOR', status: 'ACTIVE', isActive: true },
    { fullName: 'Hoàng Thị Mai Lan', email: 'manager@infracare.vn', phone: '0905100006', passwordHash: pwHash, roleCode: 'MANAGER', status: 'ACTIVE', isActive: true },
    { fullName: 'Quản trị Hệ thống', email: 'admin@infracare.vn', phone: '0905100007', passwordHash: pwHash, roleCode: 'ADMIN', status: 'ACTIVE', isActive: true },
  ]);

  const [citizen, reception, coordinator, contractorRoad, contractorLight, inspector] = users;
  const now = Date.now();

  // 3 Incident mẫu tại Đà Nẵng
  const inc1 = await IncidentModel.create({
    incidentCode: 'SC-2026-0001',
    title: 'Sụt lún mặt đường trước số 72 Bạch Đằng',
    description: 'Mặt đường bê tông nhựa ven sông Hàn bị lún sâu 15cm, tạo vũng nước gây nguy hiểm cho xe máy.',
    categoryId: categories[0]._id,
    areaId: areas[0]._id,
    locationAddress: '72 Bạch Đằng, Phường Thạch Thang, Hải Châu, Đà Nẵng',
    location: { address: '72 Bạch Đằng, Hải Châu, Đà Nẵng', lat: 16.068, lng: 108.2249 },
    severity: 'HIGH',
    priority: 'HIGH',
    slaId: slas[1]._id,
    slaDueAt: new Date(now + 18 * 3600 * 1000),
    status: 'PENDING_INSPECTION',
    coordinatorId: coordinator._id,
    verifiedBy: coordinator._id,
    verifiedAt: new Date(now - 10 * 3600 * 1000),
  });

  const inc2 = await IncidentModel.create({
    incidentCode: 'SC-2026-0002',
    title: 'Mất điện cụm đèn chiếu sáng ngã tư Điện Biên Phủ – Hà Huy Tập',
    description: 'Cụm 8 trụ đèn cao áp tại nút giao trục chính Thanh Khê tắt hoàn toàn từ 18h30, cần thay cáp ngầm khẩn cấp.',
    categoryId: categories[4]._id,
    areaId: areas[1]._id,
    locationAddress: 'Ngã tư Điện Biên Phủ – Hà Huy Tập, Thanh Khê, Đà Nẵng',
    location: { address: 'Ngã tư Điện Biên Phủ – Hà Huy Tập, Thanh Khê', lat: 16.0659, lng: 108.1874 },
    severity: 'CRITICAL',
    priority: 'URGENT',
    slaId: slas[0]._id,
    slaDueAt: new Date(now - 3 * 3600 * 1000), // Quá hạn SLA để minh họa cảnh báo
    status: 'IN_PROGRESS',
    coordinatorId: coordinator._id,
    verifiedBy: coordinator._id,
    verifiedAt: new Date(now - 14 * 3600 * 1000),
  });

  const inc3 = await IncidentModel.create({
    incidentCode: 'SC-2026-0003',
    title: 'Tắc cửa thu nước tuyến Võ Nguyên Giáp – Công viên Biển Đông',
    description: 'Cửa thu nước mưa bị rác cát bồi lấp sau đợt triều cường gây đọng nước ven đường biển Sơn Trà.',
    categoryId: categories[3]._id,
    areaId: areas[2]._id,
    locationAddress: 'Võ Nguyên Giáp, Công viên Biển Đông, Sơn Trà, Đà Nẵng',
    location: { address: 'Võ Nguyên Giáp, Sơn Trà, Đà Nẵng', lat: 16.0663, lng: 108.2458 },
    severity: 'MEDIUM',
    priority: 'NORMAL',
    slaId: slas[2]._id,
    slaDueAt: new Date(now + 24 * 3600 * 1000),
    status: 'CLOSED',
    coordinatorId: coordinator._id,
    verifiedBy: coordinator._id,
    verifiedAt: new Date(now - 72 * 3600 * 1000),
    resolvedAt: new Date(now - 30 * 3600 * 1000),
    closedAt: new Date(now - 24 * 3600 * 1000),
    closureNote: 'Đã nạo vét thông thoát hoàn toàn và nghiệm thu đạt tiêu chuẩn.',
  });

  // 6 Report mẫu xuyên suốt các giai đoạn
  const r1 = await ReportModel.create({
    reportCode: 'PA-2026-0001',
    title: 'Mặt đường Bạch Đằng bị lún sâu trước số 72',
    description: 'Mặt đường ven sông Hàn có hố lún sâu gần 15cm rất nguy hiểm khi lưu thông buổi tối.',
    categoryId: categories[0]._id,
    areaId: areas[0]._id,
    locationAddress: '72 Bạch Đằng, Hải Châu, Đà Nẵng',
    latitude: 16.068,
    longitude: 108.2249,
    location: { address: '72 Bạch Đằng, Hải Châu, Đà Nẵng', lat: 16.068, lng: 108.2249, note: 'Đối diện bến du thuyền' },
    reporterId: citizen._id,
    status: 'LINKED_TO_INCIDENT',
    incidentId: inc1._id,
    reviewedBy: reception._id,
    reviewedAt: new Date(now - 11 * 3600 * 1000),
  });

  const r2 = await ReportModel.create({
    reportCode: 'PA-2026-0002',
    title: 'Vệt lún mặt đường gần Cầu Rồng – Bạch Đằng (trùng lặp)',
    description: 'Có vết lún đường lớn gần số 72 Bạch Đằng, mong đơn vị chức năng rào chắn sớm.',
    categoryId: categories[0]._id,
    areaId: areas[0]._id,
    locationAddress: '72 Bạch Đằng, Thạch Thang, Hải Châu, Đà Nẵng',
    latitude: 16.0681,
    longitude: 108.225,
    location: { address: '72 Bạch Đằng, Hải Châu, Đà Nẵng', lat: 16.0681, lng: 108.225, note: 'Phản ánh cùng vị trí' },
    reporterId: citizen._id,
    status: 'LINKED_TO_INCIDENT',
    duplicateOfReportId: r1._id,
    incidentId: inc1._id,
    reviewedBy: reception._id,
    reviewedAt: new Date(now - 10.5 * 3600 * 1000),
  });

  const r3 = await ReportModel.create({
    reportCode: 'PA-2026-0003',
    title: 'Đèn cao áp ngã tư Điện Biên Phủ – Hà Huy Tập tắt toàn bộ',
    description: 'Từ 18h30 toàn bộ dãy đèn chiếu sáng tại nút giao bị tắt gây mất an toàn giao thông.',
    categoryId: categories[4]._id,
    areaId: areas[1]._id,
    locationAddress: 'Ngã tư Điện Biên Phủ – Hà Huy Tập, Thanh Khê, Đà Nẵng',
    latitude: 16.0659,
    longitude: 108.1874,
    location: { address: 'Ngã tư Điện Biên Phủ – Hà Huy Tập, Thanh Khê', lat: 16.0659, lng: 108.1874, note: 'Nút giao lớn' },
    reporterId: citizen._id,
    status: 'LINKED_TO_INCIDENT',
    incidentId: inc2._id,
    reviewedBy: reception._id,
    reviewedAt: new Date(now - 15 * 3600 * 1000),
  });

  const r4 = await ReportModel.create({
    reportCode: 'PA-2026-0004',
    title: 'Ngập nước cửa thu nước Võ Nguyên Giáp đoạn Công viên Biển Đông',
    description: 'Nước mưa thoát chậm do hố thu bị cát biển lấp kín.',
    categoryId: categories[3]._id,
    areaId: areas[2]._id,
    locationAddress: 'Võ Nguyên Giáp, Công viên Biển Đông, Sơn Trà, Đà Nẵng',
    latitude: 16.0663,
    longitude: 108.2458,
    location: { address: 'Võ Nguyên Giáp, Sơn Trà, Đà Nẵng', lat: 16.0663, lng: 108.2458, note: '' },
    reporterId: citizen._id,
    status: 'CLOSED',
    incidentId: inc3._id,
    reviewedBy: reception._id,
    reviewedAt: new Date(now - 74 * 3600 * 1000),
  });

  await ReportModel.create({
    reportCode: 'PA-2026-0005',
    title: 'Đèn tín hiệu ngã tư Lê Văn Hiến – Hồ Xuân Hương nhấp nháy vàng',
    description: 'Tủ điều khiển đèn tín hiệu tại ngã tư có dấu hiệu lỗi pha từ sáng nay.',
    categoryId: categories[7]._id,
    areaId: areas[3]._id,
    locationAddress: 'Ngã tư Lê Văn Hiến – Hồ Xuân Hương, Ngũ Hành Sơn, Đà Nẵng',
    latitude: 16.0268,
    longitude: 108.2421,
    location: { address: 'Ngã tư Lê Văn Hiến – Hồ Xuân Hương, Ngũ Hành Sơn', lat: 16.0268, lng: 108.2421, note: '' },
    reporterId: citizen._id,
    status: 'VERIFIED',
    reviewedBy: reception._id,
    reviewedAt: new Date(now - 2 * 3600 * 1000),
  });

  await ReportModel.create({
    reportCode: 'PA-2026-0006',
    title: 'Cành cây xà cừ gãy sà xuống đường Nguyễn Văn Linh',
    description: 'Sau cơn gió lớn có cành cây lớn gãy sà thấp xuống phần đường xe máy gần cầu Rồng.',
    categoryId: categories[5]._id,
    areaId: areas[0]._id,
    locationAddress: '118 Nguyễn Văn Linh, Hải Châu, Đà Nẵng',
    latitude: 16.0604,
    longitude: 108.2151,
    location: { address: '118 Nguyễn Văn Linh, Hải Châu, Đà Nẵng', lat: 16.0604, lng: 108.2151, note: 'Gần nút giao Hoàng Diệu' },
    reporterId: citizen._id,
    status: 'SUBMITTED',
  });

  await IncidentModel.updateOne({ _id: inc1._id }, { $set: { reportIds: [r1._id, r2._id] } });
  await IncidentModel.updateOne({ _id: inc2._id }, { $set: { reportIds: [r3._id] } });
  await IncidentModel.updateOne({ _id: inc3._id }, { $set: { reportIds: [r4._id] } });

  // 3 WorkOrder mẫu
  const wo1 = await WorkOrderModel.create({
    workOrderCode: 'CV-2026-0001',
    incidentId: inc1._id,
    title: 'Cào bóc và thảm lại mặt đường nhựa vị trí 72 Bạch Đằng',
    description: 'Rào chắn an toàn, gia cố nền hạ cấp phối đá dăm và thảm bê tông nhựa nóng dày 7cm.',
    instructions: 'Thi công ngoài giờ cao điểm, chụp đầy đủ ảnh trước/trong/sau.',
    executionUnitId: executionUnits[0]._id,
    assigneeId: contractorRoad._id,
    isRequired: true,
    priority: 'HIGH',
    assignedAt: new Date(now - 9.5 * 3600 * 1000),
    slaDueAt: new Date(now + 18 * 3600 * 1000),
    status: 'PENDING_INSPECTION',
    progressPercent: 100,
    createdBy: coordinator._id,
    acceptedAt: new Date(now - 9 * 3600 * 1000),
    completedAt: new Date(now - 1 * 3600 * 1000),
  });

  const wo2 = await WorkOrderModel.create({
    workOrderCode: 'CV-2026-0002',
    incidentId: inc2._id,
    title: 'Kiểm tra tủ điều khiển và thay đoạn cáp ngầm chiếu sáng Điện Biên Phủ',
    description: 'Khoanh vùng điểm chập cáp ngầm, thay thế aptomat bảo vệ và đấu nối lại cụm đèn cao áp.',
    instructions: 'Xử lý khẩn cấp trong ngày, đảm bảo an toàn điện lưới.',
    executionUnitId: executionUnits[1]._id,
    assigneeId: contractorLight._id,
    isRequired: true,
    priority: 'URGENT',
    assignedAt: new Date(now - 12.5 * 3600 * 1000),
    slaDueAt: new Date(now - 3 * 3600 * 1000),
    status: 'IN_PROGRESS',
    progressPercent: 60,
    createdBy: coordinator._id,
    acceptedAt: new Date(now - 12 * 3600 * 1000),
  });

  const wo3 = await WorkOrderModel.create({
    workOrderCode: 'CV-2026-0003',
    incidentId: inc3._id,
    title: 'Nạo vét hố thu nước và khơi thông tuyến cống Võ Nguyên Giáp',
    description: 'Thu gom cát rác bồi lấp và kiểm tra van một chiều cửa xả.',
    executionUnitId: executionUnits[2]._id,
    isRequired: true,
    priority: 'NORMAL',
    assignedAt: new Date(now - 70 * 3600 * 1000),
    slaDueAt: new Date(now + 24 * 3600 * 1000),
    status: 'APPROVED',
    progressPercent: 100,
    createdBy: coordinator._id,
    acceptedAt: new Date(now - 68 * 3600 * 1000),
    completedAt: new Date(now - 36 * 3600 * 1000),
    approvedAt: new Date(now - 30 * 3600 * 1000),
  });

  await AssignmentModel.insertMany([
    { workOrderId: wo1._id, executionUnitId: executionUnits[0]._id, assignedBy: coordinator._id, dueAt: wo1.slaDueAt, note: 'Giao Đội Đường bộ xử lý gấp' },
    { workOrderId: wo2._id, executionUnitId: executionUnits[1]._id, assignedBy: coordinator._id, dueAt: wo2.slaDueAt, note: 'Ưu tiên xử lý khẩn chiếu sáng' },
    { workOrderId: wo3._id, executionUnitId: executionUnits[2]._id, assignedBy: coordinator._id, dueAt: wo3.slaDueAt, note: 'Nạo vét thoát nước Sơn Trà' },
  ]);

  const insertedAtts = await AttachmentModel.insertMany([
    { entityType: 'WORK_ORDER', entityId: wo1._id, stage: 'BEFORE', tag: 'BEFORE', fileName: 'truoc-xu-ly-bach-dang.svg', mimeType: 'image/svg+xml', sizeBytes: 512, url: '/uploads/seed-road-before.svg', uploadedBy: contractorRoad._id },
    { entityType: 'WORK_ORDER', entityId: wo1._id, stage: 'DURING', tag: 'DURING', fileName: 'trong-khi-xu-ly-bach-dang.svg', mimeType: 'image/svg+xml', sizeBytes: 512, url: '/uploads/seed-road-during.svg', uploadedBy: contractorRoad._id },
    { entityType: 'WORK_ORDER', entityId: wo1._id, stage: 'AFTER', tag: 'AFTER', fileName: 'sau-xu-ly-bach-dang.svg', mimeType: 'image/svg+xml', sizeBytes: 512, url: '/uploads/seed-road-after.svg', uploadedBy: contractorRoad._id },
    { entityType: 'WORK_ORDER', entityId: wo2._id, stage: 'BEFORE', tag: 'BEFORE', fileName: 'truoc-xu-ly-dien-bien-phu.svg', mimeType: 'image/svg+xml', sizeBytes: 512, url: '/uploads/seed-light-before.svg', uploadedBy: contractorLight._id },
  ]);

  await WorkLogModel.insertMany([
    { workOrderId: wo1._id, incidentId: inc1._id, authorId: contractorRoad._id, executionUnitId: executionUnits[0]._id, actionType: 'ACCEPTED', phase: 'BEFORE', progressPercent: 10, note: 'Đã tiếp nhận lệnh công việc và điều động xe vật tư tới Bạch Đằng.', attachments: [insertedAtts[0]._id], loggedAt: new Date(now - 9 * 3600 * 1000) },
    { workOrderId: wo1._id, incidentId: inc1._id, authorId: contractorRoad._id, executionUnitId: executionUnits[0]._id, actionType: 'PROGRESS_UPDATE', phase: 'DURING', progressPercent: 55, note: 'Đã rào chắn cảnh báo, cào bóc mặt đường cũ và đầm nền đá dăm.', attachments: [insertedAtts[1]._id], loggedAt: new Date(now - 5 * 3600 * 1000) },
    { workOrderId: wo1._id, incidentId: inc1._id, authorId: contractorRoad._id, executionUnitId: executionUnits[0]._id, actionType: 'COMPLETED', phase: 'AFTER', progressPercent: 100, note: 'Hoàn tất thảm nhựa nóng và vệ sinh mặt đường. Đề nghị nghiệm thu.', attachments: [insertedAtts[2]._id], loggedAt: new Date(now - 1 * 3600 * 1000) },
    { workOrderId: wo2._id, incidentId: inc2._id, authorId: contractorLight._id, executionUnitId: executionUnits[1]._id, actionType: 'ACCEPTED', phase: 'BEFORE', progressPercent: 15, note: 'Đã kiểm tra tủ điện chiếu sáng tại nút giao Điện Biên Phủ.', attachments: [insertedAtts[3]._id], loggedAt: new Date(now - 12 * 3600 * 1000) },
    { workOrderId: wo2._id, incidentId: inc2._id, authorId: contractorLight._id, executionUnitId: executionUnits[1]._id, actionType: 'PROGRESS_UPDATE', phase: 'DURING', progressPercent: 60, note: 'Đang thay đoạn cáp ngầm bị chạm chập qua đường Hà Huy Tập.', loggedAt: new Date(now - 4 * 3600 * 1000) },
  ]);

  await InspectionModel.create({
    workOrderId: wo3._id,
    incidentId: inc3._id,
    inspectorId: inspector._id,
    result: 'APPROVED',
    notes: 'Cửa thu nước thông thoáng, mặt đường khu vực Công viên Biển Đông khô ráo.',
    checkedAt: new Date(now - 30 * 3600 * 1000),
  });

  await NotificationModel.insertMany([
    { recipientId: reception._id, title: 'Có phản ánh mới PA-2026-0006', message: 'Người dân vừa gửi phản ánh cành cây gãy tại Nguyễn Văn Linh, Hải Châu.', entityType: 'REPORT', isRead: false },
    { recipientId: coordinator._id, title: 'Phản ánh PA-2026-0005 đã sẵn sàng điều phối', message: 'Phản ánh đèn tín hiệu ngã tư Lê Văn Hiến – Hồ Xuân Hương đã xác minh hợp lệ.', entityType: 'REPORT', isRead: false },
    { recipientId: inspector._id, title: 'Công việc CV-2026-0001 chờ nghiệm thu', message: 'Đội Sửa chữa Đường bộ đã báo cáo hoàn thành sửa chữa mặt đường Bạch Đằng.', entityType: 'WORK_ORDER', entityId: wo1._id, isRead: false },
  ]);

  await AuditLogModel.insertMany([
    { actorId: coordinator._id, actorRole: 'COORDINATOR', action: 'INCIDENT_CREATED', entityType: 'Incident', entityId: inc1._id, previousState: null, newState: { status: 'OPEN', incidentCode: 'SC-2026-0001' }, reason: 'Khởi tạo sự cố từ phản ánh PA-2026-0001' },
    { actorId: contractorRoad._id, actorRole: 'EXECUTION_UNIT', action: 'WORK_ORDER_COMPLETED', entityType: 'WorkOrder', entityId: wo1._id, previousState: { status: 'IN_PROGRESS' }, newState: { status: 'PENDING_INSPECTION', progressPercent: 100 }, reason: 'Hoàn thành thi công thảm nhựa' },
    { actorId: inspector._id, actorRole: 'INSPECTOR', action: 'INSPECTION_APPROVED', entityType: 'WorkOrder', entityId: wo3._id, previousState: { status: 'PENDING_INSPECTION' }, newState: { status: 'APPROVED' }, reason: 'Nghiệm thu đạt yêu cầu kỹ thuật' },
  ]);

  console.log('[InfraCare] Seeded MongoDB initial roles, master data (Đà Nẵng), and workflow records');
}

export const seedIfEmpty = seedDatabaseIfEmpty;

// Allow running standalone via `npx tsx server/seed.ts`
const isDirectRun =
  process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isDirectRun) {
  ensureDbConnected()
    .then(() => seedIfEmpty())
    .then(() => closeDbConnection())
    .catch(async (err) => {
      console.error('[InfraCare] Seed CLI failed:', err);
      await closeDbConnection().catch(() => {});
      process.exit(1);
    });
}
