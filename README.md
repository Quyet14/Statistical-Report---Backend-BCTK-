# Task KPI API

Sườn NestJS backend cho hệ thống quản lý task, KPI và báo cáo theo schema MySQL.

## Cấu trúc chính

- `src/auth` - xác thực và login
- `src/users` - quản lý người dùng
- `src/branches` - quản lý chi nhánh
- `src/departments` - quản lý phòng ban
- `src/tasks` - quản lý task
- `src/task-logs` - ghi task log theo ngày
- `src/kpi` - KPI cá nhân và ranking
- `src/reports` - báo cáo và cron tổng hợp
- `src/common` - decorators, guards, enums, dto chung

## Chạy dự án

```bash
npm install
npm run start:dev
```

## Các API mẫu

- `POST /auth/login`
- `GET /users`
- `GET /tasks`
- `GET /tasks/mine?userId=1`
- `POST /task-logs/check`
- `GET /kpi/ranking?period=month`
- `GET /reports?period=week&scope=department`
- `POST /reports/generate`

## Ghi chú

Đây là phiên bản sườn backend mẫu, chưa kết nối database thật. Bạn có thể tiếp tục bổ sung TypeORM / Prisma trong bước sau.

## Dịch giao diện Việt–Anh

Nội dung công việc và SOP hỗ trợ lưu tiếng Việt cùng bản tiếng Anh do người dùng
nhập song song. Hệ thống không tự dịch nội dung người dùng và không gửi nội dung
đó đến dịch vụ bên ngoài. Chỉ bật sau khi kiểm tra và áp dụng migration:

```bash
node scripts/bilingual-content-schema.cjs
node scripts/bilingual-content-schema.cjs --apply
```

Sau đó cấu hình `BILINGUAL_CONTENT_ENABLED=true` và phát hành lại dịch vụ. Migration
chỉ bổ sung các cột tiếng Anh tùy chọn; không xóa hoặc sửa nội dung hiện có.

Module `i18n` là tùy chọn riêng, mặc định tắt; nếu bật, module này chỉ gửi các
nhãn giao diện cố định trong `src/i18n/i18n.catalog.ts` và
`src/i18n/ui-literal.catalog.ts` đến Anthropic. Không gửi task, checklist, SOP,
thông tin nhân viên hoặc nội dung người dùng. Không bật nếu chính sách không
cho phép gửi dữ liệu ra ngoài:

```env
UI_TRANSLATION_ENABLED=true
ANTHROPIC_API_KEY=<secret lưu riêng trong môi trường chạy>
ANTHROPIC_MODEL=<model ID được nhà cung cấp hỗ trợ>
```

Sau khi sao lưu và duyệt schema, kiểm tra trước bằng
`node scripts/i18n-schema.cjs`; chỉ áp dụng bằng
`node scripts/i18n-schema.cjs --apply`. API `GET /api/i18n/en` yêu cầu đăng nhập
và hỗ trợ phân trang để tải danh mục lớn an toàn hơn. Các bản dịch hợp lệ được
cache trong MySQL; thay đổi nhãn nguồn sẽ được nhận biết bằng hash và dịch lại
khi có yêu cầu.
