<div align="center">
  <img src="../assets/logo.svg" width="72" height="72" alt="Agy Powertools Logo" />
  <h1>Agy Powertools</h1>
  <p><strong>Plugin mở rộng cục bộ cho Antigravity 2.0</strong></p>
  <p>13 ngôn ngữ giao diện, thống kê ngữ cảnh và mức sử dụng, chuyển đổi nhiều tài khoản, ước tính hạn mức, proxy không cần TUN, đồng bộ đa thiết bị, hỗ trợ SSH và WSL2, tác nhân phụ mô hình bên thứ ba</p>
  <!-- plugin-badges:start -->
  <p>
    <a href="https://github.com/WhiteBr1ck/agy-powertools/releases"><img src="https://img.shields.io/github/v/release/WhiteBr1ck/agy-powertools?label=Release&color=2563eb" height="20" alt="Release" /></a>
    <a href="https://github.com/WhiteBr1ck/agy-powertools/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/WhiteBr1ck/agy-powertools/ci.yml?label=CI" height="20" alt="CI" /></a>
    <a href="../LICENSE"><img src="https://img.shields.io/github/license/WhiteBr1ck/agy-powertools?label=License&color=16a34a" height="20" alt="MIT License" /></a>
    <img src="https://img.shields.io/badge/Antigravity-2.33--2.43%2B-0f172a" height="20" alt="Antigravity 2.33-2.43+" />
    <img src="https://img.shields.io/badge/Node.js-%3E%3D22.13-339933" height="20" alt="Node.js >= 22.13" />
    <img src="https://img.shields.io/badge/Platform-Windows%20%7C%20macOS%20%7C%20Linux%20%7C%20WSL2-475569" height="20" alt="Platform" />
  </p>
  <!-- plugin-badges:end -->
  <p><a href="../README.md">简体中文</a> | <a href="README_ZH_TW.md">繁體中文</a> | <a href="../README_EN.md">English</a> | <a href="README_FR.md">Français</a> | <a href="README_JA.md">日本語</a> | <a href="README_KO.md">한국어</a> | <a href="README_DE.md">Deutsch</a> | <a href="README_ES.md">Español</a> | <a href="README_RU.md">Русский</a> | <strong>Tiếng Việt</strong> | <a href="README_PT_BR.md">Português (BR)</a> | <a href="README_TR.md">Türkçe</a> | <a href="README_TH.md">ไทย</a></p>
  <p>
    <a href="#ảnh-chụp-màn-hình">Ảnh chụp màn hình</a> |
    <a href="#tính-năng">Tính năng</a> |
    <a href="#stable-và-beta">Stable và Beta</a> |
    <a href="#cài-đặt">Cài đặt</a> |
    <a href="#cấu-hình">Cấu hình</a> |
    <a href="#lịch-sử-phiên-bản">Lịch sử phiên bản</a>
  </p>
</div>

<p align="center">
  <img src="./images/hero-workspace.png" alt="Không gian làm việc Agy Powertools" width="100%" />
</p>

> Gắn vào Antigravity 2.0 thông qua giao diện gỡ lỗi cục bộ và đọc cơ sở dữ liệu phiên cùng tệp nhật ký cục bộ ở chế độ chỉ đọc. Plugin không sửa đổi tệp cài đặt của ứng dụng và không mở trang web bên ngoài.

---

## Ảnh chụp màn hình

<table>
  <tr>
    <th width="50%">Chỉ báo khung nhập, hạn mức vòng kép &amp; thanh Git</th>
    <th width="50%">Tiến độ, hạn mức &amp; tác nhân phụ trong Tổng quan</th>
  </tr>
  <tr>
    <td>
      <img src="./images/card-composer.png" alt="Cửa sổ bật lên ngữ cảnh, tốc độ, hạn mức và thanh Git ở khung nhập" width="100%" />
      <p>Xem phân tách ngữ cảnh, đường cong kép tốc độ gần đây và tỷ lệ trúng cache, cùng hạn mức 5 giờ và theo tuần (kèm mốc nhịp độ 7 ngày ở bản Beta) cạnh khung nhập, với thanh nhánh Git tùy chọn phía trên ô nhập (Beta).</p>
    </td>
    <td>
      <img src="./images/card-overview-panel.png" alt="Tiến độ tác vụ, hạn mức và tác nhân phụ trong bảng Tổng quan" width="100%" />
      <p>Hiển thị thanh tiến độ từng bước trực tiếp, danh sách kiểm tra công việc, số lượt gọi công cụ, hạn mức tài khoản hiện tại và các tác nhân phụ liên kết trong bảng Tổng quan bên phải, hỗ trợ ghim trên cửa sổ hẹp.</p>
    </td>
  </tr>
  <tr>
    <th>Tổng quan sử dụng (Giao diện Sáng)</th>
    <th>Tổng quan sử dụng (Giao diện Tối)</th>
  </tr>
  <tr>
    <td>
      <img src="./images/card-dashboard-light.png" alt="Tổng quan sử dụng ở giao diện sáng" width="100%" />
      <p>Tổng hợp số yêu cầu, token, tỷ lệ trúng cache, chi phí ước tính, biểu đồ nhiệt hoạt động và tình trạng mô hình cho chu kỳ hạn mức tuần hiện tại, kèm bộ lọc theo tài khoản và nguồn.</p>
    </td>
    <td>
      <img src="./images/card-dashboard-dark.png" alt="Tổng quan sử dụng ở giao diện tối" width="100%" />
      <p>Tự động đồng bộ theo giao diện sáng và tối của ứng dụng, so sánh tỷ trọng token, tỷ trọng chi phí, tỷ lệ trúng cache và thời gian phản hồi token đầu tiên giữa các mô hình.</p>
    </td>
  </tr>
  <tr>
    <th>Sự kiện yêu cầu &amp; Bộ lọc nguồn</th>
    <th>Chuyển đổi nhiều tài khoản, Đếm ngược &amp; Biểu đồ tiêu hao (Mặc định tắt)</th>
  </tr>
  <tr>
    <td>
      <img src="./images/card-requests.png" alt="Sự kiện yêu cầu và bộ lọc nguồn" width="100%" />
      <p>Lọc từng yêu cầu theo tài khoản, nguồn, mô hình, cuộc trò chuyện và kết quả, đánh dấu các lần rớt cache trong khoảng ngắn, nén ngữ cảnh và mô hình phản hồi thực tế (Beta).</p>
    </td>
    <td>
      <img src="./images/card-accounts.png" alt="Chuyển đổi nhiều tài khoản và biểu đồ tiêu hao hạn mức" width="100%" />
      <p>Lưu trữ và chuyển đổi nhiều tài khoản Google cục bộ qua kho chứng thực của hệ điều hành, hiển thị hạn mức 5 giờ và theo tuần, bộ đếm ngược đặt lại và biểu đồ tiêu hao cục bộ (Beta).</p>
    </td>
  </tr>
  <tr>
    <th>Cài đặt phân nhóm, 13 ngôn ngữ &amp; Giao diện tùy chỉnh</th>
    <th>Tùy chọn tài khoản, Proxy không cần TUN &amp; Kiểm soát cập nhật</th>
  </tr>
  <tr>
    <td>
      <img src="./images/card-settings.png" alt="Cài đặt phân nhóm và chủ đề CSS tùy chỉnh" width="100%" />
      <p>Sáu tab phân loại có tìm kiếm xuyên tab, 13 ngôn ngữ giao diện, phông chữ và độ đậm cục bộ, bố cục thu gọn, tô màu bong bóng tin nhắn người dùng và quản lý CSS tùy chỉnh nhiều chủ đề.</p>
    </td>
    <td>
      <img src="./images/card-proxy.png" alt="Tùy chọn tài khoản và cài đặt proxy không cần TUN" width="100%" />
      <p>Định tuyến Antigravity qua proxy HTTP hoặc SOCKS5 mà không cần TUN toàn hệ thống, hỗ trợ tự động phát hiện proxy cục bộ, kiểm tra kết nối và lối tắt mở trực tiếp trên Windows.</p>
    </td>
  </tr>
  <tr>
    <th>AI nâng cao &amp; Tác nhân phụ bên ngoài (Beta, mặc định tắt)</th>
    <th>Đồng bộ đa thiết bị, WebDAV &amp; Kênh cập nhật</th>
  </tr>
  <tr>
    <td>
      <img src="./images/card-ai-assist.png" alt="Tính năng AI nâng cao và bộ chọn mô hình nhiều cột" width="100%" />
      <p>Bao gồm dịch quá trình suy nghĩ, tự động dịch tiêu đề, dự đoán ý định trong khung nhập, cải thiện lời nhắc và các tác nhân phụ qua MCP dùng Codex cục bộ, Claude Code CLI hoặc mô hình tùy chỉnh.</p>
    </td>
    <td>
      <img src="./images/card-channels.png" alt="Đồng bộ hệ thống và chuyển kênh cập nhật" width="100%" />
      <p>Tổng hợp mức sử dụng giữa nhiều thiết bị qua thư mục dùng chung hoặc SSH, đồng bộ cài đặt không nhạy cảm qua WebDAV (Beta) và chuyển đổi kênh cập nhật giữa Stable và Beta trong mục Giới thiệu.</p>
    </td>
  </tr>
</table>

---

## Tính năng

- **13 ngôn ngữ giao diện**: Hỗ trợ tiếng Trung giản thể, tiếng Trung phồn thể, tiếng Anh, tiếng Pháp, tiếng Nhật, tiếng Hàn, tiếng Đức, tiếng Tây Ban Nha, tiếng Nga, tiếng Việt, tiếng Bồ Đào Nha (Brazil), tiếng Thổ Nhĩ Kỳ và tiếng Thái cho menu, hộp thoại, cài đặt và bảng Swarm mà không làm thay đổi nội dung trò chuyện hay khối mã; hỗ trợ tải lại nóng `custom-i18n.json`.
- **Chỉ báo ngữ cảnh, tốc độ và hạn mức**: Hiển thị phân tách danh mục ngữ cảnh, tỷ lệ tái sử dụng cache và số lần nén cạnh khung nhập, cùng đường cong kép thông lượng và tỷ lệ trúng cache, thời gian tới token đầu tiên và tùy chọn vòng hạn mức đồng tâm `5 giờ + Tuần` kèm quầng viền quanh khung nhập.
- **Bảng thống kê cục bộ và đồng bộ đa thiết bị**: Thêm trang `Powertools` ở thanh bên (và cửa sổ mở nhanh tùy chọn trên thanh tiêu đề) kết hợp mức sử dụng của ứng dụng máy tính và `agy` CLI, hỗ trợ 16 đơn vị tiền tệ theo tỷ giá trực tiếp cùng tùy chọn tổng hợp qua thư mục dùng chung hoặc SSH giữa nhiều thiết bị (không bao giờ đồng bộ nội dung trò chuyện).
- **Bố cục, tìm kiếm toàn văn và bảng Tổng quan**: Cung cấp khoảng cách thu gọn, tô màu bong bóng tin nhắn người dùng, chọn phông chữ cục bộ và CSS tùy chỉnh; mở rộng tìm kiếm gốc sang nội dung tin nhắn, khối mã và lệnh terminal; hiển thị tiến độ tác vụ, trạng thái tác nhân phụ và hạn mức trong Tổng quan cùng số tin chưa đọc trên thanh tác vụ khi hội thoại nền hoàn tất.
- **Thao tác phiên và trợ lý nhập liệu**: Tạo nhánh hội thoại mới từ bất kỳ phản hồi nào, sửa tin nhắn đã gửi tại chỗ, xuất cuộc trò chuyện ra Markdown, mở tệp trong trình soạn thảo ngoài kèm nhảy tới đúng dòng qua **Mở bằng >**, kéo thả thư mục để tạo dự án, tự chuyển tệp cục bộ lớn hơn 20 MB sang tham chiếu gốc và tùy chọn chuyển đoạn văn bản dài khi dán thành tệp đính kèm `.txt`.
- **Chuyển đổi nhiều tài khoản và proxy không cần TUN (mặc định tắt)**: Cô lập nhiều tài khoản Google cục bộ qua Windows Credential Manager, macOS Keychain hoặc Linux Secret Service kèm tùy chọn tự chuyển khi cạn hạn mức và chế độ chỉ hiển thị hai khung Gemini; định tuyến Antigravity qua HTTP hoặc SOCKS5 kèm tự động phát hiện proxy cục bộ, kiểm tra kết nối và ép HTTP/1.1.
- **Hỗ trợ SSH từ xa và WSL2**: Đọc phiên làm việc và dữ liệu thống kê từ xa trong cửa sổ SSH trên máy tính mà không cần cài thêm gì lên máy chủ; tự động xử lý kết nối xuyên hệ thống, cô lập thông tin đăng nhập và khởi chạy lại trong môi trường Windows + WSL2.
- **Tính năng AI thử nghiệm (mặc định tắt)**: Cung cấp dịch quá trình suy nghĩ (dùng bộ dịch miễn phí không cần đăng nhập tích hợp sẵn hoặc mô hình AI tùy chỉnh), tự động dịch tiêu đề hội thoại mới, dự đoán tiếp nối bằng phím `Tab`, nhà cung cấp tùy chỉnh 4 giao thức (OpenAI, OpenAI Responses, Anthropic, Gemini) và tác nhân phụ bên ngoài qua MCP dùng Codex cục bộ hoặc mô hình tùy chỉnh.

---

## Stable và Beta

Powertools duy trì hai kênh phát hành là **Ổn định (Stable)** và **Beta**, dùng chung cùng một bộ cài đặt cục bộ và dữ liệu lịch sử sử dụng.

| Hạng mục | Ổn định (Stable) | Beta |
| --- | --- | --- |
| Nhánh phiên bản | `v2.20.x` | `v2.21.0-beta.x` |
| Kênh mặc định | Bật sẵn khi cài mới | Chủ động chuyển trong Cài đặt |
| Nhịp phát hành | Ổn định hơn, tập trung vào bản sửa đã kiểm chứng và tương thích ứng dụng | Thường xuyên hơn, đưa tính năng mới ra sớm để hoàn thiện |
| Phù hợp cho | Công việc hằng ngày cần hành vi ổn định | Trải nghiệm sớm tính năng mới và đóng góp phản hồi |

### Cách chuyển kênh cập nhật

1. Mở **Powertools -> Cài đặt** và cuộn xuống mục **Giới thiệu** ở cuối bất kỳ tab cài đặt nào (chẳng hạn **Hệ thống** hoặc **Tài khoản & Proxy**).
2. Đổi **Kênh cập nhật** sang **Beta** hoặc **Ổn định (Stable)**, sau đó nhấn **Kiểm tra cập nhật** để cài đặt.
3. Khi chuyển từ Beta về Stable, plugin **không ép hạ phiên bản**. Bản dựng hiện tại sẽ được giữ nguyên cho tới khi có phiên bản Stable mới hơn được phát hành. Việc chuyển kênh giữ nguyên cài đặt, tài khoản đã lưu và lịch sử sử dụng cục bộ.

### Điểm nổi bật trong v2.20.0 Stable

Các tính năng sau từ `v2.20.0-beta.x` hiện đã có trong bản `v2.20.0` Stable (tính năng thử nghiệm mới sẽ có trước trên `v2.21.0-beta.x`):

- **Không gian làm việc và xem trước ngoại tuyến**: Thanh trạng thái Git và chuyển nhánh phía trên khung nhập (mở thư mục làm việc, tìm và chuyển nhánh cục bộ, nhận diện worktree đang dùng, mặc định tắt); xem trước tài liệu Office ngoại tuyến cho `.xlsx`, `.csv`, `.tsv` và `.docx` (mặc định tắt); xem trước tệp HTML cục bộ trong trình duyệt tích hợp (mặc định tắt).
- **Trợ lý AI và tác nhân phụ bên ngoài**: Bổ sung backend **Claude Code CLI** cục bộ cho tác nhân phụ bên ngoài; bộ chọn nhiều cột hợp nhất cho nhà cung cấp, mô hình và mức độ suy luận; công cụ cải thiện lời nhắc trong khung nhập (mặc định `Alt+Shift+E`, hỗ trợ ghi phím tắt tùy chỉnh và khôi phục một chạm, mặc định tắt); tùy chọn ngôn ngữ đích dịch độc lập và lời nhắc dịch tiêu đề thanh bên tùy chỉnh.
- **Lập kế hoạch hạn mức và nguồn bổ sung**: Đường mốc nhịp độ hạn mức tuần 7 ngày và gợi ý hạn mức trung bình theo ngày; ảnh chụp hạn mức ngoại tuyến, ghi chú tài khoản và biểu đồ tiêu hao mở bằng một cú nhấp; cấu hình nguồn sử dụng bổ sung (bật/tắt riêng việc gộp `agy` CLI, đưa vào phiên T3 Code Antigravity ACP cục bộ và tùy chọn tính các mô hình kiểm tra an toàn); hiển thị mô hình phản hồi thực tế và biến thể định tuyến trong thống kê và sự kiện yêu cầu.
- **Chủ đề, đồng bộ và tùy chọn chi tiết**: Trình quản lý CSS tùy chỉnh nhiều chủ đề (4 mẫu tích hợp sẵn bao gồm `pixel-mascots`, tệp `.css` riêng từng chủ đề và nút khôi phục mẫu); đồng bộ WebDAV cho cài đặt không chứa bí mật, chủ đề CSS, từ điển tùy chỉnh và ghi chú tài khoản; giới hạn tốc độ khung hình hiệu ứng trên macOS (15 đến 60 FPS); tiền tố ngày tạo trên tiêu đề thanh bên, tự mở rộng khối suy nghĩ chính, tự thu gọn thẻ công cụ MCP; danh mục tiện ích đồng hành cộng đồng có kiểm tra cài đặt cục bộ.

---

## Tính năng vui (Nhưng đẹp mắt)

<p align="center">
  <img src="./images/card-border-beam.webp" alt="Xem trước viền sáng khung nhập khi đang làm việc" width="100%" />
</p>

<p align="center">
  <img src="./images/card-sidebar-beam.webp" alt="Xem trước viền sáng hội thoại đang chạy ở thanh bên" width="100%" />
</p>

<p align="center">
  <img src="./images/card-progress-orb.webp" alt="Xem trước quả cầu hạt 3D tiến độ tác vụ" width="100%" />
</p>

- **Viền sáng khung nhập khi đang làm việc (mặc định tắt)**: Sử dụng shader WebGL nhẹ chạy dọc viền khung nhập trong lúc agent xử lý và ngừng kết xuất khi rảnh, đi kèm 6 bảng màu và thanh chỉnh tốc độ `0.25x - 2.0x`.
- **Viền sáng hội thoại đang chạy ở thanh bên (mặc định tắt)**: Làm nổi bật các cuộc trò chuyện đang chạy ở thanh bên với 3 kiểu **Quét đáy**, **Xung sáng bên trong** hoặc **Hào quang bên ngoài**, chuyển sang màu hổ phách khi chờ phê duyệt.
- **Quả cầu tiến độ tác vụ 3D (có thể tắt riêng)**: Hiển thị quả cầu hạt 3D trong thẻ Tiến độ tác vụ ở bảng Tổng quan bên phải, biến đổi theo 5 trạng thái trực tiếp (Đang suy luận, Đang tìm kiếm, Đang xử lý, Đang soạn phản hồi và Đang kết nối) và tự tạm dừng khi cửa sổ mất tiêu điểm hoặc bị ẩn; có thể tắt riêng trong **Cài đặt -> Thống kê & Hội thoại** để chỉ giữ lại danh sách bước và thanh chấm tiến độ.

---

## Cài đặt

> Yêu cầu: Đã cài và mở Antigravity ít nhất một lần. Sử dụng Node.js cục bộ `>= 22.13` hoặc tự động chuyển sang `agy-node` đi kèm Antigravity. Không cần `npm install` hay quyền quản trị viên.

### Cách 1: Nhờ Agent tự động cài đặt (khuyến nghị)

Gửi lời nhắc sau cho Antigravity hoặc một coding agent cục bộ khác:

> Hãy cài đặt Agy Powertools từ https://github.com/WhiteBr1ck/agy-powertools . Đọc trước README_EN.md và docs/INSTALL_AGENT.md, sau đó chạy trình cài đặt thống nhất do dự án cung cấp bằng Node.js cục bộ hoặc runtime đi kèm của Antigravity. Giữ nguyên tất cả plugin khác, cài đặt tài khoản và lịch sử trò chuyện, không đóng cưỡng bức ứng dụng đang chạy. Kiểm tra phiên bản sau khi cài và nhắc tôi nếu cần khởi động lại ứng dụng.

Xem chi tiết tại [Hướng dẫn cài đặt cho Agent](INSTALL_AGENT.md).

### Cách 2: Cài đặt qua dòng lệnh

Tải và giải nén bản ZIP mới nhất từ [Releases](https://github.com/WhiteBr1ck/agy-powertools/releases) (hoặc clone kho lưu trữ này), rồi chạy:

```powershell
# Windows (PowerShell)
powershell -NoProfile -ExecutionPolicy Bypass -File .\install.ps1
```

```sh
# macOS / Linux / WSL2
sh ./install.sh
```

Cài đặt lại giữ nguyên cấu hình đã lưu và không đóng cưỡng bức Antigravity. Sau khi xong việc, hãy khởi động lại Antigravity; mục **Powertools** sẽ xuất hiện ở thanh bên trái. Trên macOS, mở ứng dụng gốc sẽ tự khởi chạy lại một lần kèm cờ gỡ lỗi khi cần, hoặc bạn có thể tạo ứng dụng khởi chạy trực tiếp tại `~/Applications/Antigravity (Powertools).app` trong Cài đặt (nếu ghim lên Dock, ứng dụng gốc có chữ ký sẽ mở thành một biểu tượng Dock riêng do cơ chế khớp Bundle ID của macOS; bạn có thể xóa trình khởi chạy bất kỳ lúc nào trong **Cài đặt -> Hệ thống** hoặc kéo vào Thùng rác).

**Nếu lần khởi động đầu tiên không kết nối được và không thấy Powertools** (không dùng TUN hay proxy hệ thống): Antigravity tắt plugin khi ngoại tuyến. Trên Windows, hãy thoát hẳn Antigravity rồi chạy lệnh sau trong PowerShell với cổng của bạn. Sau đó bật proxy tích hợp trong phần cài đặt tài khoản và mạng của Powertools.

```powershell
$env:HTTP_PROXY = $env:HTTPS_PROXY = 'http://127.0.0.1:7890'
Start-Process "$env:LOCALAPPDATA\Programs\antigravity\Antigravity.exe" -ArgumentList '--proxy-server=http://127.0.0.1:7890'
```

### Cập nhật và gỡ cài đặt

- **Cập nhật trong ứng dụng**: Vào **Powertools -> Cài đặt -> Giới thiệu -> Kiểm tra cập nhật** rồi nhấn **Cài đặt bản cập nhật**. Gói cập nhật được kiểm tra SHA-256 và tự động hoàn tác nếu khởi động gặp lỗi.
- **Gỡ cài đặt**: Chạy `powershell -NoProfile -ExecutionPolicy Bypass -File .\uninstall.ps1` (Windows) hoặc `sh ./uninstall.sh` (macOS / Linux / WSL2). Thêm `--keep-settings` để giữ lại cấu hình cá nhân. Lịch sử trò chuyện gốc, tài khoản và các plugin khác không bị ảnh hưởng.

---

## Cấu hình

Tất cả tùy chọn áp dụng trực tiếp trên 6 tab phân loại trong **Powertools -> Cài đặt**, hỗ trợ tìm kiếm xuyên tab, đặt lại từng mục, xuất/nhập JSON và khôi phục mặc định toàn bộ.

<details>
<summary><strong>Mở rộng toàn bộ cài đặt, biến môi trường và đường dẫn</strong></summary>

### Chung

| Cài đặt | Mặc định | Mô tả |
| --- | --- | --- |
| Bật Powertools | Bật | Công tắc tổng; tạm dừng các phần mở rộng giao diện nhưng vẫn giữ cấu hình đã lưu |
| Ngôn ngữ | Theo hệ thống | Chọn một trong 13 ngôn ngữ giao diện |
| Phông chữ và độ đậm cục bộ | Theo ứng dụng | Tìm phông cục bộ và đặt phông cùng độ đậm cho giao diện và mã nguồn (terminal giữ mặc định) |
| Bố cục thu gọn | Bật | Thu gọn chiều cao dòng, khoảng cách khối và hàng công cụ mà vẫn giữ cỡ chữ gốc |
| Tô màu bong bóng tin nhắn người dùng | Tắt | Thêm màu nền và viền cho tin nhắn người dùng với bảng màu sẵn, màu tùy chỉnh và mức độ pha trộn |
| CSS tùy chỉnh | Tắt | Tải lại nóng tệp `custom.css` cục bộ; bản Beta bổ sung trình quản lý nhiều chủ đề với 4 mẫu tích hợp |
| Tổng quan nhanh trên thanh tiêu đề | Tắt | Thêm nút ở góc trên bên phải để mở cửa sổ bật lên Powertools ngay trên hội thoại đang mở |

### Hiệu ứng & Thanh bên

| Cài đặt | Mặc định | Mô tả |
| --- | --- | --- |
| Tốc độ khung hình hiệu ứng (Beta) | Theo màn hình | Giới hạn tốc độ kết xuất chỉ báo trạng thái và quả cầu 3D ở 15, 24, 30, 45 hoặc 60 FPS trên macOS |
| Viền sáng khung nhập khi đang làm việc | Tắt | Hiệu ứng viền sáng chạy quanh khung nhập khi xử lý với 6 bảng màu và thanh tốc độ |
| Quầng hạn mức khung nhập | Tắt | Vẽ hạn mức còn lại dọc viền khung nhập kèm tùy chọn chu kỳ và tông màu |
| Viền sáng cho hội thoại đang chạy ở thanh bên | Tắt | Hiệu ứng quét hoặc xung quanh các hội thoại đang chạy ở thanh bên (chuyển màu hổ phách khi chờ duyệt) |
| Hiển thị ngày tạo trong tiêu đề thanh bên (Beta) | Tắt | Thêm tiền tố ngày tạo `MM-DD` màu dịu mà không thay đổi tiêu đề đã lưu |
| Nhóm hội thoại đang chạy ở thanh bên | Tắt | Ghim các hội thoại đang chạy, tác nhân phụ và mục chờ phê duyệt lên đầu thanh bên |
| Số hội thoại mỗi dự án | `Mặc định (6)` | Điều chỉnh số cuộc trò chuyện hiển thị cho mỗi dự án (`Mặc định (6)`, `1-10` hoặc `Hiện tất cả`) |
| Huy hiệu chưa đọc trên thanh tác vụ | Bật | Hiển thị số `(N)` chưa đọc trên tiêu đề cửa sổ khi hội thoại chạy nền hoàn tất |
| Luôn hiện mục lục / Giữ mở Tổng quan | Bật | Giữ thanh điều hướng lượt luôn hiển thị và bảo toàn trạng thái bảng Tổng quan khi chuyển hội thoại |
| Ghim Tổng quan trong cửa sổ hẹp | Tắt | Giữ bảng Tổng quan gắn bên phải khi cửa sổ hẹp (cũng có thể bật/tắt bằng nút ghim trên Tổng quan) |
| Thanh worktree và nhánh trên khung nhập (Beta) | Tắt | Hiển thị đường dẫn không gian làm việc và bộ chuyển nhánh Git cục bộ có tìm kiếm phía trên khung nhập |

### Thống kê & Hội thoại

| Cài đặt | Mặc định | Mô tả |
| --- | --- | --- |
| Gộp nguồn sử dụng bên ngoài | Bật CLI / còn lại tắt | Gộp mức dùng `agy` CLI; bản Beta thêm công tắc CLI riêng, T3 Code ACP cục bộ và mô hình kiểm tra an toàn |
| Cơ sở chi phí / Đơn vị token / Tiền tệ | Tiêu chuẩn / `K/M/B` / `USD` | Chọn bảng giá tiêu chuẩn/khuyến mãi, đơn vị rút gọn quốc tế hoặc tiếng Trung và 16 loại tiền tệ theo tỷ giá trực tiếp |
| Vòng ngữ cảnh / Tốc độ và thống kê | Bật | Phân tách ngữ cảnh và đồng hồ tốc độ với kiểu màu ngữ nghĩa, màu trầm hoặc chỉ biểu tượng |
| Chỉ báo hạn mức khung nhập | Tắt | Hiển thị hạn mức `Tự động`, `5 giờ`, `Tuần` hoặc vòng kép đồng tâm `5 giờ + Tuần` cạnh vòng ngữ cảnh |
| Tiến độ tác vụ / Hạn mức trong Tổng quan | Bật / Tắt | Quả cầu 3D (bật/tắt riêng được), thanh tiến độ 20 chấm, danh sách bước và hạn mức tài khoản hoặc Codex |
| Thống kê tác nhân phụ / Thời lượng lượt / Chân trang | Bật / Bật / Tắt | Mức dùng từng tác nhân phụ, tiêu đề thời lượng lượt (nhấn để xem công cụ) và thống kê cuối mỗi phản hồi |
| Cập nhật theo giai đoạn / Tìm và đọc song song | Tắt / Tắt | Báo tiến độ ngắn rồi thu gọn khi hoàn tất; tùy chọn gợi ý gộp các lượt tìm kiếm và đọc tệp |
| Tự động mở rộng khối suy nghĩ (Beta) | Tắt | Giữ khối suy nghĩ ở hội thoại chính ở trạng thái mở trong khi tôn trọng thao tác thu gọn thủ công |
| Tự động thu gọn thẻ công cụ MCP (Beta) | Tắt | Thu gọn thẻ công cụ MCP đã xong (hoặc mặc định) mà không ẩn thẻ đang chạy, chờ duyệt hoặc gặp lỗi |
| Tìm kiếm toàn văn trong hộp tìm kiếm gốc | Bật | Tìm trong nội dung tin nhắn, khối mã và lệnh terminal ngay trong cửa sổ tìm kiếm gốc |
| Phân nhánh / Sửa / Xuất / Menu tệp | Bật | Phân nhánh phiên, sửa tin nhắn tại chỗ, xuất Markdown, **Mở bằng >** và phân tích lệnh `ssh` khi dán |
| Tự đính kèm văn bản dài khi dán | Tắt | Chuyển văn bản thuần vượt ngưỡng (`1K-8K` ký tự) thành tệp đính kèm `.txt` riêng cho phiên |
| Xem trước Office (Beta) | Tắt | Xem trước ngoại tuyến `.xlsx`, `.csv`, `.tsv` và `.docx` với tìm kiếm, trang tính và mục lục |
| Xem trước HTML cục bộ (Beta) | Tắt | Mở tệp `.html` / `.htm` cục bộ trong trình duyệt tích hợp qua mã thông báo loopback ngẫu nhiên |
| Kéo thả thư mục vào thanh bên | Bật | Kéo thư mục cục bộ vào thanh bên để tạo hoặc mở dự án |

### Tài khoản & Proxy

| Cài đặt | Mặc định | Mô tả |
| --- | --- | --- |
| Bật chuyển đổi nhiều tài khoản | Tắt | Chủ động bật kèm lưu ý rủi ro; bộ chuyển ở thanh bên, tùy chọn ẩn hạn mức Claude/GPT và tự động chuyển |
| Proxy riêng cho ứng dụng (không cần TUN) | Tắt | Proxy HTTP / SOCKS5 / HTTPS hỗ trợ tự phát hiện, kiểm tra kết nối, ép HTTP/1.1 và lối tắt mở trực tiếp |

### Hệ thống

| Cài đặt | Mặc định | Mô tả |
| --- | --- | --- |
| Tự khởi chạy lại / Ứng dụng mở trực tiếp trên macOS | Bật / Tùy chọn | Tự khởi chạy lại một lần kèm cờ gỡ lỗi khi khởi động nguội, hoặc tạo trình khởi chạy trong `~/Applications` |
| Mục tiêu ngữ cảnh (Thử nghiệm) | `Mặc định` | Chọn `Mặc định`, `256K`, `500K` hoặc `1M` (`Mặc định` giữ nguyên hành vi gốc) |
| Đồng bộ mức sử dụng đa thiết bị | Tắt | Tổng hợp thống kê qua thư mục dùng chung hoặc SSH (không đồng bộ nội dung trò chuyện) kèm xuất an toàn quyền riêng tư |
| Đồng bộ WebDAV (Beta) | Tắt | Đồng bộ cài đặt không bí mật, chủ đề CSS, từ điển tùy chỉnh và ghi chú tài khoản mà không tải lên thông tin xác thực |
| Sao lưu và đặt lại cài đặt | - | Xuất/nhập tệp JSON cấu hình (không gồm thông tin bí mật) hoặc khôi phục mặc định |
| Kênh cập nhật | `Ổn định (Stable)` | Chuyển đổi giữa Stable và Beta trong Giới thiệu mà không ép hạ phiên bản |

### Nâng cao (Beta)

| Cài đặt | Mặc định | Mô tả |
| --- | --- | --- |
| Dịch quá trình suy nghĩ / Tóm tắt hoạt động | Tắt | Dịch khối suy nghĩ và tóm tắt bước bằng bộ dịch miễn phí tích hợp hoặc mô hình AI tùy chỉnh; bản Beta hỗ trợ ngôn ngữ đích độc lập |
| Tự động dịch tiêu đề hội thoại mới | Tắt | Dịch tại chỗ tiêu đề tự sinh không thuộc ngôn ngữ đích; bản Beta hỗ trợ lời nhắc tùy chỉnh |
| Dự đoán ý định khung nhập | Tắt | Gợi ý tiếp nối nội tuyến bằng phím `Tab` khi khung nhập trống và đang rảnh |
| Cải thiện lời nhắc khung nhập (Beta) | Tắt | Nhấn `Alt+Shift+E` (tùy chỉnh được phím tắt) để viết lại bản nháp dựa trên ngữ cảnh dự án kèm khôi phục một chạm |
| Tác nhân phụ (Powertools) | Tắt | Giao tác vụ kho mã cục bộ qua MCP cho Codex cục bộ, Claude Code CLI (Beta) hoặc mô hình tùy chỉnh |
| Nhà cung cấp tùy chỉnh và bộ chọn mô hình | - | Cấu hình nhà cung cấp OpenAI, OpenAI Responses, Anthropic và Gemini với bộ chọn nhiều cột thống nhất |

### Biến môi trường & đường dẫn

| Tên / Đường dẫn | Mô tả |
| --- | --- |
| `ANTIGRAVITY_USER_DATA_DIR` | Thư mục dữ liệu người dùng Antigravity tùy chỉnh cho hồ sơ tách biệt |
| `ANTIGRAVITY_CLI_DATA_DIR` | Thư mục dữ liệu `agy` CLI tùy chỉnh (mặc định `~/.gemini/antigravity-cli`) |
| `ANTIGRAVITY_CDP_PORT_FILE` | Đường dẫn chỉ định tới `DevToolsActivePort` (cũng hỗ trợ `AGY_BROWSER_ACTIVE_PORT_FILE`) |
| `~/.gemini/config/plugins/agy-powertools/` | Tệp plugin và tập lệnh thực thi đã cài đặt |
| `~/.gemini/antigravity/plugin_data/agy-powertools/` | Cài đặt đã lưu, siêu dữ liệu tài khoản, lịch sử hạn mức và bộ nhớ đệm bảng giá |

</details>

---

## Tiện ích cộng đồng

Các tiện ích dưới đây do tác giả cộng đồng duy trì và phát hành độc lập, không nằm trong gói phát hành chính thức của Powertools. Chúng chạy song song với Powertools theo ranh giới đã thống nhất; hướng dẫn cài đặt, phạm vi tương thích và báo lỗi thuộc về kho lưu trữ của từng dự án. Hãy tự kiểm tra mã nguồn bên thứ ba trước khi cài đặt.

- **[agy-supplier-models](https://github.com/holoiallo/agy-supplier-models)** (bởi [`@holoiallo`](https://github.com/holoiallo), [Releases](https://github.com/holoiallo/agy-supplier-models/releases)): Tái sử dụng cấu hình nhà cung cấp tùy chỉnh của Powertools để đưa mô hình bên thứ ba vào bộ chọn mô hình gốc cho hội thoại chính và gọi công cụ.
- **[agy-colab-panel](https://github.com/cyscjl/agy-colab-panel)** (bởi [`@cyscjl`](https://github.com/cyscjl), [Releases](https://github.com/cyscjl/agy-colab-panel/releases)): Hiển thị số dư CU của Google Colab và mức dùng RAM/GPU ngay trong Antigravity, hỗ trợ giữ kết nối nền và tự động xếp hàng.
- **[agy-powertools-mods-windows-tray](https://github.com/Arcueid77/agy-powertools-mods-windows-tray)** (bởi [`@Arcueid77`](https://github.com/Arcueid77), [Releases](https://github.com/Arcueid77/agy-powertools-mods-windows-tray/releases)): Tiện ích khay hệ thống tùy chọn cho Windows x64 giúp ẩn các cửa sổ Antigravity đã thu nhỏ vào khay hệ thống và khôi phục khi cần.
- **[agy-powertools-mods-agent-commander](https://github.com/buguoshixc/agent-commander)** (bởi [`@buguoshixc`](https://github.com/buguoshixc), [Releases](https://github.com/buguoshixc/agent-commander/releases)): Kết nối các agent lập trình ACP/CLI cục bộ (DSH, Qoder Desktop/CLI, OpenCode, Gemini CLI) vào subagent của Powertools và MCP chính thức.

**Phát triển tiện ích đồng hành**: Xem chi tiết tại [Hướng dẫn phát triển plugin đồng hành](COMPANION_PLUGINS.md). Tiện ích mới cần tuân theo quy ước đặt tên thư mục và ID `agy-powertools-mods-<slug>`, cài song song trong `~/.gemini/config/plugins/` mà không sửa tệp của Powertools, gắn thuộc tính `data-agy-ext-root` cho nút DOM gốc được chèn vào và chỉ đọc các biến CSS chủ đề cùng siêu dữ liệu nhà cung cấp dùng chung. Sau khi hoàn tất, bạn có thể mở pull request thêm mục vào `plugins/registry.json` để xuất hiện trong danh mục Cài đặt.

---

## Lịch sử phiên bản

### v2.20.31

**Sửa lỗi**
- **ai** Sửa lỗi dự đoán ý định và cải thiện prompt không có kết quả khi dịch vụ AI chỉ hỗ trợ xuất theo luồng, hoặc với một số mô hình suy nghĩ trước (#952, PR #953)
- **privacy** Sửa lỗi cookie và một số mã đăng nhập trong yêu cầu được dán không được che trước khi gửi đến dịch vụ AI (#955, PR #956)

### v2.20.30

**Sửa lỗi**
- **subagents** Sửa lỗi thanh bên hiển thị thiếu số tác vụ con khi các thành viên Swarm đang chờ tác vụ nền (PR #948)
- **subagents** Sửa lỗi bảng tác nhân phụ Codex hiển thị cùng một đoạn văn bản hai lần sau khi gọi công cụ (#945, PR #946)
- **requests** Sửa lỗi phải cuộn ngang bảng yêu cầu khi cửa sổ hẹp (#950)
- **files** Sửa lỗi xem trước CSV dồn phần còn lại của tệp vào một ô khi trong ô có dấu ngoặc kép (PR #944)

### v2.20.29

**Tính năng mới**
- **plugins** Thêm vào danh mục plugin đồng hành Mobile Web (dùng Antigravity trên máy tính từ trình duyệt điện thoại) và ZMemory (lưu bộ nhớ dự án bằng Markdown) (PR #863, PR #931)

**Sửa lỗi**
- **context** Sửa lỗi thiếu phân loại ngữ cảnh và tốc độ có thể dừng ở yêu cầu cũ khi xem cuộc trò chuyện trên máy tính khác (#936)
- **sidebar** Sửa lỗi thẻ gốc của Antigravity hiện ra thoáng qua phía sau thẻ xem trước ở thanh bên (#938)
- **requests** Sửa lỗi chữ chồng lên nhau trong bảng yêu cầu ở một số ngôn ngữ (#939, PR #940)
- **files** Sửa lỗi xem trước CSV chia cột sai khi trong ô có xuống dòng (PR #935)

<details>
<summary>v2.20.28 / v2.20.0</summary>

### v2.20.28

**Tính năng mới**
- **plugins** Thêm Family Usage vào danh mục plugin đồng hành. Plugin này tổng hợp mức sử dụng trên các thiết bị trong nhóm gia đình (PR #925)

**Sửa lỗi**
- **accounts** Sửa lỗi tự động chuyển tài khoản không thực hiện sau khi đếm ngược mà không có thông báo khi cuộc trò chuyện khác còn chạy. Giờ sẽ báo đang chờ và chuyển sau khi chúng kết thúc
- **accounts** Tự động chuyển tài khoản xét cả hạn mức 5 giờ, hạn mức tuần và gói, không còn chọn tài khoản sắp hết hạn mức tuần chỉ vì hạn mức 5 giờ cao hơn một chút
- **proxy** Sửa lỗi chỉ một lần hết thời gian kết nối proxy cũng làm gián đoạn tác vụ của tác tử phụ. Giờ bước đó sẽ tự động thử lại (#914)
- **files** Sửa lỗi trên Windows cửa sổ trình soạn thảo có thể không hiện khi mở tệp bằng VS Code hoặc trình khác (#927, PR #932)
- **wsl** Sửa lỗi trong WSL khi mở thư mục chứa tệp luôn mở thư mục Documents (#929)
- **macos** Sửa lỗi tự động khởi động lại trên macOS và Linux đôi khi đóng cả cửa sổ vừa mở (#934)

### v2.20.27

**Sửa lỗi**
- **update** Sửa lỗi cập nhật trong ứng dụng trên Windows thất bại và quay về phiên bản cũ khi chương trình khác đang dùng thư mục plugin. Nếu cập nhật lên phiên bản này vẫn thất bại, hãy cài đặt thủ công một lần (#910)
- **accounts** Sửa lỗi tài khoản có thể không tự động chuyển khi thông báo hết hạn mức không phải tiếng Anh
- **subagents** Sửa lỗi độ dài ngữ cảnh của Kimi K3, GLM-5.4, MiniMax M4 và Qwen4 hiển thị quá nhỏ và có thể bị nén quá sớm (#912)
- **subagents** Sửa lỗi không tải được danh sách mô hình tác tử phụ của plugin đồng hành khi plugin khởi động chậm (#909)

### v2.20.26

**Tính năng mới**
- **plugins** Thêm Token Stats, hiển thị chi tiết mức sử dụng token, vào danh sách plugin đồng hành (PR #895)

**Sửa lỗi**
- **overview** Sửa lỗi còn lại vùng vô hình nhưng vẫn bấm được ở bên phải sau khi thu gọn bảng Tổng quan đã ghim bằng phím tắt hoặc nút (PR #889)
- **overview** Sửa lỗi các thẻ liên tục đổi vị trí khi dùng cùng plugin đồng hành cũng thêm thẻ vào Tổng quan (PR #887)
- **quota** Sửa lỗi ước tính hạn mức tuần có thể luôn hiển thị `-` sau khi dùng hạn mức trên thiết bị khác (#896)
- **wsl** Sửa lỗi ngữ cảnh và tốc độ liên tục biến mất trong cửa sổ Windows khi máy khác kết nối tới WSL qua SSH, hoặc khi chạy Antigravity bản Linux trong WSL (#897)
- **files** Nêu rõ lý do khi không thể xem trước tệp Office nằm ngoài thư mục dự án hiện tại (#829)

### v2.20.25

**Sửa lỗi**
- **subagents** Sửa lỗi tác nhân phụ đã xong vẫn tiếp tục chờ, thậm chí hết thời gian và mất kết quả, vì chương trình do nó khởi chạy vẫn đang chạy
- **sidebar** Sửa lỗi thay đổi số cuộc trò chuyện hiển thị cho mỗi dự án ở thanh bên không có tác dụng trên Antigravity 2.43 trở lên (PR #880)

### v2.20.24

**Sửa lỗi**
- **quota** Sửa lỗi ước tính hạn mức vẫn có thể quá cao sau khi chu kỳ mới bắt đầu hoặc hạn mức được khôi phục giữa chu kỳ (#885)
- **updates** Sửa lỗi không tải được bản cập nhật qua proxy trên một số phiên bản Node.js. Nếu cập nhật lên phiên bản này vẫn thất bại, hãy tạm tắt proxy rồi thử lại hoặc cài đặt thủ công (#886)
- **proxy** Sửa lỗi không kết nối được qua proxy tới địa chỉ HTTPS nhập bằng địa chỉ IP (#874, PR #876)
- **subagents** Sửa lỗi tác nhân phụ Codex hiển thị tổng mức dùng của cả lượt chạy như mức chiếm ngữ cảnh, có thể báo sai 100% (#871)

### v2.20.23

**Sửa lỗi**
- **quota** Sửa lỗi ước tính hạn mức quá cao hoặc hiển thị `-` sau khi hạn mức được khôi phục giữa chu kỳ, chẳng hạn đợt đặt lại Giáng sinh (#862, #865)
- **quota** Sửa lỗi ước tính quá cao khi hạn mức bị trừ trễ vài phút và bị nhầm là mức dùng của thiết bị khác (#857)
- **compatibility** Sửa lỗi plugin không hiển thị và báo sai là không tương thích sau khi khởi động trên máy cấu hình thấp (#858)
- **fonts** Sửa lỗi có thể bị treo khi kéo thanh cuộn của danh sách phông chữ (#838)
- **remote-control** Giảm tình trạng bị treo khi tải tin nhắn cũ trong cuộc trò chuyện trên thiết bị khác (#845)
- **progress** Sửa lỗi danh sách việc cũ chưa xong vẫn hiển thị sau khi các lượt trò chuyện sau đã kết thúc (#864)
- **sync** Giảm lưu lượng của thư mục đồng bộ; lịch sử lớn được đồng bộ thưa hơn (#850)

### v2.20.22

**Sửa lỗi**
- **fonts** Sửa lỗi ứng dụng bị treo khi mở danh sách phông chữ trên máy cài nhiều phông chữ (#838, PR #848)
- **remote-control** Sửa lỗi cuộc trò chuyện trên thiết bị khác cứ hiển thị đang tải và tin nhắn cũ thường không tải được (#845, PR #849)

### v2.20.21

**Sửa lỗi**
- **accounts** Sửa lỗi không tự động chuyển tài khoản khi hạn mức đã hết nhưng vẫn hiển thị còn một ít. Nay có thể tìm được tài khoản phù hợp cho Orchestrator (Neon / Carbon) và mô hình của nhà cung cấp tùy chỉnh, đồng thời bỏ qua tài khoản không có mô hình hiện tại (#833)
- **auto-allow** Sửa lỗi tự động cho phép yêu cầu quyền không hoạt động khi Antigravity dùng giao diện riêng không phải tiếng Anh (#840)
- **providers** Sửa lỗi yêu cầu tới CommandCode bị từ chối vì thiếu mã phiên (#839)
- **updates** Hoãn cập nhật tự động khi tác nhân phụ bên ngoài đang chạy để không làm gián đoạn công việc (PR #844)
- **install** Sửa lỗi cài đặt và cập nhật thất bại khi `.gemini` nằm trên ổ đĩa exFAT (#843)
- **git** Sửa lỗi nhánh trùng tên với thẻ hiển thị sai trong danh sách ở khung nhập và không chuyển được (PR #834)

### v2.20.20

**Sửa lỗi**
- **prompt-enhance** Sửa lỗi cải thiện câu lệnh làm mất tham chiếu `@tệp` và lệnh gạch chéo. Câu hỏi vẫn là câu hỏi, không biến thành yêu cầu sửa mã
- **overview** Sửa lỗi bảng tổng quan biến mất sau khi di chuyển cửa sổ giữa các màn hình có tỷ lệ hiển thị khác nhau (PR #832)
- **proxy** Sửa lỗi proxy chỉ có mật khẩu bị mất mật khẩu và không kết nối được sau khi khởi động lại trong ứng dụng (PR #827)
- **subagents** Sửa lỗi cuộc trò chuyện ban đầu bị đánh thức khi cuộc trò chuyện khác đã tiếp quản việc chờ tác nhân phụ bên ngoài (#828)

### v2.20.19

**Sửa lỗi**
- **translate** Sửa lỗi toàn bộ khối suy nghĩ bị dịch lại sau khi suy nghĩ kết thúc. Các đoạn đã dịch được giữ lại và chỉ dịch phần còn thiếu (#822)
- **remote-control** Sửa lỗi cuộc trò chuyện Remote Control dài không hiển thị ngữ cảnh, tốc độ và mức sử dụng. Cuộc trò chuyện cực dài vẫn có thể không hiển thị (PR #810)

### v2.20.18

**Sửa lỗi**
- **compat** Tương thích với cấu trúc dòng cài đặt mới của Antigravity 2.43.0, khắc phục lỗi cơ chế bảo vệ tương thích chặn nạp tiện ích sau khi cập nhật (#817, #819, PR #812)
- **i18n** Hỗ trợ giao diện đa ngôn ngữ chính thức của Antigravity 2.42+ / 2.43.0 cho đồng bộ kiểu nhóm thanh bên, menu chuột phải, sao chép chỉ câu trả lời cuối, đọc trạng thái phiên trực tiếp và nhận diện nhãn thời lượng tiếng Thổ Nhĩ Kỳ (PR #821)

### v2.20.17

**Sửa lỗi**
- **overview** Giữ ổn định khoảng chu kỳ tuần hiện tại khi làm mới hạn mức để trang Tổng quan không còn nhấp nháy qua lại giữa thống kê trong ngày và cả tuần

### v2.20.16

**Tính năng mới**
- **plugins** Thêm Project Style (tùy chỉnh màu sắc, biểu tượng và huy hiệu chưa đọc theo dự án, PR #791) và Command Hang Guard (giới hạn thời gian chờ thông báo lệnh nền để tránh treo im lặng, PR #808) vào danh mục tiện ích cộng đồng

**Sửa lỗi**
- **settings** Đưa hai mục dùng chung Công cụ dịch và Ngôn ngữ đích lên đầu nhóm Dịch, bỏ các menu lặp lại trong ba khung con và ẩn khung tiêu đề rỗng khi không dùng mô hình AI (#807)
- **quota** Khắc phục lỗi tính sai thời điểm bắt đầu chu kỳ hạn mức tuần khi thời gian đặt lại từ máy chủ dao động nhẹ trong cùng chu kỳ
- **accounts** Hỗ trợ định dạng tệp token đăng nhập hợp nhất của Antigravity 2.40 cho chuyển đổi tài khoản và đọc hạn mức qua Remote-SSH (#655)
- **sidebar** Loại bỏ trạng thái đang chạy tồn đọng của hội thoại đã kết thúc và tác tử con cũ để hiệu ứng và huy hiệu thanh bên không bị kẹt (PR #792)
- **sidebar** Tự động áp dụng lại giới hạn số hội thoại hiển thị mỗi dự án khi thanh bên gắn chậm sau lúc khởi động (#800, PR #804)
- **providers** Nâng giới hạn độ dài khóa API nhà cung cấp tùy chỉnh từ 512 lên 8192 ký tự và ghi cảnh báo khi bỏ qua mục lưu trữ bị lỗi (#801, PR #802)
- **intent** Tăng ngân sách token đầu ra cho các mô hình suy luận Gemini trong dự đoán ý định để tránh trả về gợi ý rỗng (#795, PR #796)
- **macos** Nhận diện các gói ứng dụng Antigravity đã đổi tên hoặc đóng gói lại bằng mã định danh ứng dụng thay vì chỉ theo tên tệp (PR #786)

### v2.20.15

**Sửa lỗi**
- **codex** Sửa lỗi các chỉnh sửa tệp của tác nhân phụ Codex hiển thị `(+0 -0)` bằng cách lấy lại số dòng thêm/xóa và nội dung diff thật từ nhật ký phiên cục bộ, đồng thời hiển thị loại thao tác khi chưa có số dòng

### v2.20.14

**Tính năng mới**
- **remote-control** Hỗ trợ đo lường trực tiếp cho hội thoại Remote Control (`rc~`) một cửa sổ không cần SSH: vòng ngữ cảnh, tốc độ, TTFT, chi tiết lượt trong Tổng quan, tiến độ và thống kê tác nhân phụ (#777)
- **subagents** Hiển thị trạng thái tác nhân phụ bên ngoài đang chạy hoặc chờ phản hồi trên thanh một dòng phía trên ô nhập, bấm để mở đầu ra trực tiếp và đồng bộ dải sáng khung nhập (#772, #778)
- **context** Thêm mức 400K vào cài đặt Mục tiêu ngữ cảnh và thanh chuyển nhanh theo từng hội thoại (#780)
- **providers** Tự động gắn mã phiên tách biệt cho yêu cầu OpenCode Go để tránh bị nhà cung cấp giới hạn tần suất (#527, #783)

**Sửa lỗi**
- **remote-control** Sửa lỗi dải sáng thanh bên, dải sáng ô nhập, xem trước khi di chuột, tải trước, phân nhánh và phạm vi bản nháp bị hỏng với ID Remote Control (`rc~`) chứa dấu ngã (PR #776)
- **sidebar** Giảm chi phí vẽ lại và bổ sung bộ nhớ đệm trạng thái cho dải sáng thanh bên và nhóm theo dõi, hạ mạnh mức dùng CPU và GPU (#785)
- **install** Sửa lỗi cài đặt và cập nhật trên Windows khi thư mục người dùng là liên kết thư mục trỏ tới thư mục thật chứa ký tự không phải ASCII (#779)
- **wsl** Sửa lỗi tìm cổng gỡ lỗi trên WSL2 khi tên người dùng Windows chứa ký tự không phải ASCII (PR #781)
- **i18n** Sửa bản dịch tĩnh cho "Message from parent agent" trên đủ 13 ngôn ngữ (#784)

### v2.20.13

**Sửa lỗi**
- **models** Gộp tên mô hình cũ "Gemini 4 X" và tên mới "Gemini X" thành một mục thống nhất trong Tổng quan, Yêu cầu, Bảng giá và bộ lọc (#771, PR #775)

### v2.20.12

**Tính năng mới**
- **sidebar** Thêm tùy chọn hộp thoại xác nhận trước khi lưu trữ cuộc trò chuyện hoặc dự án (mặc định tắt, mặc định đặt tiêu điểm ở nút Hủy để tránh thao tác nhầm) (PR #768)
- **plugins** Thêm Delete Guard (bảo vệ chống xóa nhầm hai lớp cho chế độ Turbo, hiện hỗ trợ Windows x64) vào danh mục tiện ích cộng đồng (PR #773)

**Sửa lỗi**
- **pricing** Hỗ trợ định dạng bảng mới trên trang giá Google AI Studio giúp làm mới bảng giá chính thức trên bản Stable hoạt động bình thường (PR #765)
- **webdav** Sửa lỗi lưu mật khẩu WebDAV trong WSL để gọi đúng Windows Credential Manager (#767, PR #769)

### v2.20.11

**Sửa lỗi**
- **pricing** Hỗ trợ tên hiển thị mô hình Gemini không có số 4 trên Antigravity 2.42.0 và tích hợp sẵn giá chuẩn Gemini Helium, khắc phục lỗi trống chi phí và không tính được ngân sách hạn mức (#763, PR #762)
- **routing** Nhận diện tên Gemini không có số 4 cùng mô hình phản hồi tương ứng để không báo nhầm khác dòng mô hình (#761, PR #762)
- **accounts** Áp dụng cùng quy tắc khớp tên cho kiểm tra gói miễn phí và khả năng hỗ trợ mô hình của tài khoản (PR #762)
- **hooks** Tự động tắt hook đánh thức khi tắt tác nhân phụ ngoài để tránh khởi chạy thừa Node trong các lệnh gọi MCP thông thường (#757)
- **i18n** Tương thích với nhãn thời lượng xử lý đa ngôn ngữ chính thức của Antigravity 2.42.0 và ẩn phụ đề máy cục bộ trên thanh bên

### v2.20.10

**Tính năng mới**
- **sidebar** Thêm tùy chọn (mặc định tắt) ẩn hậu tố "This computer" ở tiêu đề dự án và phụ đề hội thoại cục bộ trên thanh bên trái để tăng độ rộng hiển thị tên dự án (PR #755)
- **plugins** Bổ sung Auto Skill (ghi nhận kinh nghiệm xử lý lỗi và quản lý Skill theo từng bước) vào danh mục tiện ích cộng đồng (PR #727)

**Sửa lỗi**
- **linux** Hỗ trợ Antigravity 2.42.0 đổi tên tệp thực thi và mục desktop trên Linux thành `antigravity-app` để việc nhận diện và khôi phục khởi chạy hoạt động bình thường (#747, PR #754)
- **preview** Sửa lỗi xem trước tài liệu Office bị thất bại khi thuộc tính trong dấu ngoặc kép chứa ký tự `>` chưa thoát (PR #730)
- **wsl** Sửa lỗi phân tích điểm gắn ổ đĩa WSL nhận nhầm khi không có dấu phân tách tùy chọn sau gốc ổ đĩa (PR #737)
- **update** Sửa lỗi so sánh phiên bản xử lý nhầm chuỗi phiên bản không hợp lệ thành thứ tự hợp lệ (PR #736)

### v2.20.9

**Tính năng mới**
- **i18n** Nâng giới hạn từ điển dịch tùy chỉnh lên 5000 mục và ghi cảnh báo khi bị cắt bớt (#708, PR #711)
- **plugins** Thêm Chat Images (tường ảnh và tệp trong cuộc trò chuyện kèm xem trước và nhảy tới tin nhắn) vào danh mục tiện ích đồng hành cộng đồng (PR #703)

**Sửa lỗi**
- **compat** Hiển thị thẻ thông báo độc lập ở góc dưới bên phải cửa sổ chính khi bản cập nhật gây mất tương thích, hỗ trợ kiểm tra, cài đặt một chạm và chi tiết chẩn đoán thu gọn được (#704, PR #710)
- **update** Chuyển việc khôi phục dịch vụ nền do máy chủ quản lý khi cập nhật lỗi sang tiến trình tách biệt có giãn cách và giới hạn số lần thử, tránh khởi chạy lặp lại hoặc nhầm trạng thái hoàn tác cũ (#693, PR #695)
- **windows** Hỗ trợ nâng quyền quản trị theo yêu cầu khi khởi động lại ứng dụng Antigravity đang chạy với quyền quản trị (#706, PR #707)
- **native** Luôn chuyển sang đọc phân mảnh khi đọc trực tiếp tài nguyên giao diện cục bộ thất bại, bổ sung trạng thái kết nối cổng gỡ lỗi trong chẩn đoán và bỏ qua proxy biến môi trường rò rỉ trên kết nối cục bộ (#649)
- **accounts** Tự động chuyển sang đọc byte thô trên chuỗi khóa Linux khi giải mã UTF-8 gặp lỗi lúc tra cứu thông tin đăng nhập (#701, PR #705)
- **accounts** Truyền nhóm hạn mức của tài khoản khi kiểm tra khả năng hỗ trợ mô hình để tránh nhận định sai giữa các nhóm (PR #700)
- **ui** Nhận diện bảng điều khiển tiện ích đồng hành ở khung phụ bên phải và loại khỏi danh sách chuyển tab lân cận để tránh che khuất ngoài ý muốn (#691, PR #696)
- **composer** Cho phép tự động đính kèm văn bản dán tối đa 1 MB thành tệp `.txt` trong cửa sổ SSH từ xa (#713, PR #716)
- **proxy** Hỗ trợ mẫu nhiều ký tự đại diện `*.` và tên miền bắt đầu bằng dấu chấm trong quy tắc bỏ qua proxy (PR #699)
- **plugins** Tách riêng dung lượng ngữ cảnh của lượt gần nhất khỏi tổng tích lũy cả phiên cho các tiện ích đồng hành (#697, PR #698)

### v2.20.8

**Tính năng mới**
- **ui** Hiển thị thống kê từng lượt (thời gian, token và tốc độ) ở cuối mỗi phản hồi trong khung trò chuyện phụ `/btw` (PR #628)

**Sửa lỗi**
- **update** Cho phép tiến trình nền tự kiểm tra và cài đặt bản cập nhật tương thích cùng phiên bản chính khi bản nâng cấp ứng dụng gây lỗi tương thích giao diện, kèm giãn cách giới hạn tần suất và chống lặp phiên bản đã hoàn nguyên (PR #667)
- **ui** Ngăn lớp phủ Tổng quan bên phải tự động bật lên khi chuyển đổi giữa các cửa sổ hẹp hoặc chia đôi (#654, PR #664)
- **sidebar** Sửa lỗi giới hạn số cuộc trò chuyện mỗi dự án ở thanh bên không có tác dụng hoặc không tìm thấy trên giao diện đã dịch, đồng thời đặt lại các nhóm đang mở khi thay đổi giới hạn (#671, PR #674)
- **ssh** Tải tài nguyên giao diện theo từng phần qua SSH và WSL2 trong khi vẫn giữ nguyên lỗi gốc, đồng thời gộp các yêu cầu thống kê từ xa chạy song song để giảm độ trễ (#636, #672, PR #686)
- **wsl** Mở đúng đường dẫn WSL2 bằng Windows Explorer khi dùng "Hiển thị trong thư mục" (#650)
- **windows** Quét thêm lối tắt trong màn hình nền được chuyển hướng, thư mục dùng chung và khởi động, chỉ gỡ các tham số do Powertools thêm khi khôi phục và tự sửa môi trường kích hoạt tác nhân phụ (#547, PR #629, PR #690)
- **macos** Không nhận nhầm cửa sổ máy tính cục bộ kế thừa biến môi trường SSH từ terminal là phiên SSH từ xa (PR #663)
- **subagents** Khôi phục cơ chế tự động thử lại trường giới hạn token đầu ra cho các nhà cung cấp tương thích OpenAI khi chưa cấu hình cố định (#680, PR #683)
- **translation** Hủy ngay các yêu cầu song song còn lại khi một lượt dịch tóm tắt AI hàng loạt bị lỗi, đồng thời đếm đúng mọi chữ cái Unicode cho tiêu đề tiếng Thái, Ả Rập và Hy Lạp (#681, PR #684)
- **sync** Sửa lỗi lọc thư mục ACP ngoài tùy chỉnh khi đồng bộ nhiều thiết bị, đặt lại thời gian chờ làm mới thủ công, xung đột khi dừng và gắn lại cũng như lỗi dọn thư mục không rỗng trên Windows (#682, PR #685)
- **i18n** Làm rõ các nhãn tiếng Trung dễ nhầm trong menu worktree và hội thoại, trau chuốt tiếng Anh và sửa chuỗi dự phòng cùng dạng số nhiều (PR #641, PR #642)
- **perf** Giải phóng các nút đo thời gian không còn gắn trên trang và gộp các lần làm mới vùng chat liên tiếp để giảm giật lag và tăng bộ nhớ khi trò chuyện dài (#678)

### v2.20.7

**Sửa lỗi**
- **native** Hỗ trợ Antigravity 2.41.0 và 2.41.1, khắc phục lỗi chú thích nổi và danh sách hội thoại thanh bên khiến giao diện tiện ích không tải được sau khi nâng cấp (#648, #660, PR #651, PR #653)
- **stability** Dừng nạp lại kịch bản giao diện liên tục khi gặp lỗi tương thích, tránh tình trạng bộ nhớ tăng dần hoặc ứng dụng bị thoát đột ngột (#661, PR #662)
- **perf** Tạm dừng vẽ viền sáng khung nhập khi thu gọn, cuộn ra khỏi màn hình hoặc mất tiêu điểm, đồng thời tuân thủ tốc độ khung hình đã cấu hình để giảm tải GPU (#625)

### v2.20.6

**Tính năng mới**
- **update** Cho phép cập nhật tiện ích qua biến môi trường khi `~/.gemini` là kho lưu trữ Git dotfiles (#607, #616)

**Sửa lỗi**
- **ui** Ngăn dấu ngã đơn trong câu trả lời (như khoảng số) bị gạch ngang nhầm, vẫn giữ nguyên gạch ngang hai dấu ngã chuẩn (#618)
- **perf** Tránh ghi đè toàn bộ tệp bộ nhớ đệm mức dùng và mẫu hạn mức lặp đi lặp lại khi rảnh (#617)
- **composer** Chuyển tệp văn bản, mã nguồn và nhật ký dán từ máy thành tham chiếu đường dẫn giống kéo thả gốc (#597)
- **translation** Cô lập văn bản gốc khi dịch quá trình suy nghĩ và loại bỏ đầu ra lệch hướng để không làm hỏng bộ nhớ đệm (#604, #610)
- **subagents** Hỗ trợ chọn mức suy luận persistent cho GPT-6.3 Astra và nhận diện trong tự động chọn mức nhẹ (#605, #613)
- **i18n** Áp dụng từ điển tùy chỉnh (`custom-i18n.json`) cho lời chào và gợi ý trên màn hình chính (#614)
- **windows** Sửa lỗi phát hiện tiến trình khi tên người dùng Windows chứa ký tự không phải ASCII hoặc dấu ngoặc (#606, #615)
- **privacy** Che giấu thêm tiêu đề xác thực Basic và khóa truy cập bí mật (#570, #571)

### v2.20.5

**Sửa lỗi**
- **accounts** Giữ nguyên tài khoản và ghi chú khi không đọc được danh sách tài khoản (#581, #600)
- **native** Sửa lỗi kết nối lại liên tục khi mở cửa sổ quá lâu (#572)
- **macOS / Linux** Sửa lỗi không thể kích hoạt nền hoặc tự mở cửa sổ sau khi cập nhật trên macOS và Linux (#584)
- **update** Tắt kiểm tra cập nhật sẽ hủy cài đặt tự động đang chờ, đồng bộ cài đặt giữa các cửa sổ và giảm thông báo lỗi sai (#582)
- **composer** Giữ tham chiếu tệp và dòng mới khi sửa tin nhắn cũ, không ghi đè bản nháp nếu gửi lại thất bại (#579)
- **progress** Tiếp tục hiển thị công cụ chạy song song và xóa lỗi cùng tác vụ của lượt trước (#576)
- **usage** Tính cả phiên từ phiên bản Orca mới, sửa tên mô hình cũ và chi tiết sử dụng (#583, #598, #599)
- **translation** Các yêu cầu dịch đang chạy không còn ghi lại kết quả sau khi xóa bộ nhớ đệm (#578)
- **ui** Giữ ổn định vị trí các số ở thanh dưới, dùng màu chủ đề cho thanh bên và đồng bộ cỡ chữ thống kê với trình đơn gốc (#569, #596, #601)

### v2.20.4

**Sửa lỗi**
- **native** Hỗ trợ Antigravity 2.40.0. Sửa lỗi giao diện plugin không hiện và bị kẹt ở bước chờ cửa sổ Antigravity sau khi cập nhật (#573, PR #591)

### v2.20.3

**Sửa lỗi**
- **codex** Sửa lỗi Codex bản Microsoft Store bị báo là chưa cài đặt khi việc phát hiện mất quá nhiều thời gian (#568)
- **update** Sửa lỗi cập nhật trong ứng dụng lần nào cũng thất bại với thông báo đang có bản cập nhật chạy (#475)

### v2.20.2

**Sửa lỗi**
- **macos** Sửa lỗi mọi lệnh gọi công cụ MCP bị chặn sau khi cài đặt trên macOS (#554, PR #562)
- **ui** Sửa lỗi nút chế độ giọng nói vẫn hiển thị khi đã bật tùy chọn ẩn nút này (#559, PR #560)
- **subagents** Bỏ khung xanh vuông xuất hiện khi chọn ô nhập liệu ở thanh bên tác tử con (#553)
- **launcher** Thông báo khi khởi động giờ nêu đúng lý do là lần này Powertools không được tải cùng Antigravity, thay vì báo đã cập nhật (#547)
- **ssh** Trên SSH ưu tiên Node từ xa có hỗ trợ thống kê; nếu quá cũ, phần thống kê phiên sẽ đề nghị nâng lên Node.js 22.13 trở lên (#539)
- **outline** Sửa lỗi các chấm điều hướng trong Tổng quan và thanh bên bị lệch ở các cuộc trò chuyện có chỉnh sửa tại chỗ hoặc quay lui (#561)
- **quota** Sửa lỗi ước tính 100% hạn mức tuần ra thấp hơn nhiều so với thực tế khi có nhiều mẫu (#548)
- **subagents** Tác tử con bên ngoài giới hạn số lần thử lại khi nén ngữ cảnh hoặc gọi công cụ sai định dạng, và cuộc trò chuyện chính vẫn được đánh thức khi máy chủ MCP thoát bất ngờ (PR #543, PR #556)

### v2.20.1

**Sửa lỗi**
- **settings** Cài đặt đã lưu không còn bị đặt lại về mặc định khi không đọc được tệp cài đặt lúc khởi động, và tốc độ trung bình không còn hiển thị cao hơn tốc độ đỉnh (#534)
- **translate** Dịch AI tùy chỉnh không còn trả lời bản tóm tắt bước và lệnh như chỉ dẫn, không còn ghi nhận bản dịch suy nghĩ rỗng là thành công, và dịch cả các khối suy nghĩ tải muộn cùng câu hỏi phụ (`/btw`) (#523, #524, #525, #508)
- **perf** Sửa lỗi đôi khi CPU nền tăng cao khi bật tự động dịch tiêu đề cuộc trò chuyện mới (#491)
- **update** Bản cập nhật trong ứng dụng bị gián đoạn sẽ tự khôi phục, và sau khi cập nhật sẽ kiểm tra phiên bản mới đã thực sự chạy (#477)
- **edit** Sửa lỗi Enter và Esc đôi khi không hoạt động khi sửa tin nhắn tại chỗ, khiến ô nhập bị kẹt trong tin nhắn cũ (PR #538)
- **sidebar** Tên dự án không còn bị lặp trong tiêu đề khi Antigravity 2.39 nhóm theo dự án, và menu con của danh sách theo dõi không còn đóng sớm (#537, PR #484)
- **ui** Sửa chú thích bị lệch của các chấm mục lục, cùng vòng sáng và thay đổi tiêu đề còn sót lại sau khi tắt tùy chọn giao diện (#530, PR #533, PR #502)
- **i18n** Dịch menu ngữ cảnh hệ thống của Antigravity 2.39 và hoàn thiện văn bản tiếng Trung phồn thể còn sót trên màn hình chính (PR #486, #497)
- **subagents** Sửa lỗi cuộc trò chuyện chính không được đánh thức khi tác tử phụ bên ngoài hoàn tất, tác vụ kẹt ở trạng thái đang chạy sau khi máy chủ gặp sự cố, và quyền hỏi tiếp không giới hạn trong cuộc trò chuyện hiện tại; nhận diện cửa sổ 1M của DeepSeek V4 (#540, #496, #479, PR #483)
- **progress** Sửa thời gian của các công cụ chạy song song và huy hiệu trùng lặp trong phần tổng quan (PR #513)
- **wsl** Sửa lời nhắc khởi động lại lặp lại trên WSL2 khi appendWindowsPath đặt là false (#518)
- **macos** Sửa lỗi sao chép tệp có đường dẫn chứa ký tự không phải ASCII hoặc khoảng trắng (#507)
- **accounts** Hiển thị lý do cụ thể khi chuyển tài khoản thất bại, và tự khôi phục khi kết nối lúc khởi động hoặc làm mới hạn mức trong Antigravity 2.39 thất bại (PR #482, #478)

### v2.20.0

**Tính năng**
- **stable** Hợp nhất toàn bộ `v2.20.0-beta.1` đến `beta.23` vào bản Stable: tương thích và đồng bộ hạn mức Antigravity 2.39.0, tác nhân phụ Claude Code CLI cục bộ kèm đánh thức tự động gốc (#437), tự động phát hiện ACP bên ngoài và gộp hạn mức theo tài khoản, thanh nhánh Git, xem trước Office ngoại tuyến và HTML cục bộ, trình quản lý CSS đa chủ đề, đồng bộ WebDAV, tối ưu prompt, vạch nhịp hạn mức tuần 7 ngày, đối chiếu biến thể định tuyến, ẩn thông tin tài khoản (PR #433) và danh mục tiện ích đồng hành kèm Agent Commander ACP Bridge (PR #466)
- **i18n** Thêm công tắc riêng để bản địa hóa giao diện gốc Antigravity, có thể giữ nguyên tiếng Anh mà chỉ dịch Powertools (#470, PR #471)
- **ui** Thêm tùy chỉnh độ dày viền sáng khung nhập khi đang xử lý (PR #445)
- **subagents** Kết quả tác nhân phụ bên ngoài nay kèm thông tin mức dùng ngữ cảnh trực tiếp (PR #426)

**Sửa lỗi**
- **perf** Giảm tải dịch giao diện khi phản hồi đang truyền và tạm dừng theo dõi nền khi giao diện gốc để tiếng Anh (#452)
- **update** Sửa lỗi cập nhật Windows với đường dẫn người dùng không phải ASCII (#454, PR #456) và tự thử lại khi tệp sao lưu tạm thời bị khóa (#461)
- **subagents** Tự động phục hồi khi mô hình suy luận chạm giới hạn độ dài trong lúc nén ngữ cảnh (#472, PR #473)
- **sidebar** Giữ đúng thứ tự nhóm đang chạy và sửa lỗi mất mục khi bật giữ mục đã đọc (PR #450)
- **ui** Căn chỉnh thẻ `[Tab]` và nút làm mới (PR #451), đồng bộ cỡ chữ dòng mô hình thực tế và cải thiện khớp Markdown cho dự đoán ý định (#458)
- **sidecar** Thêm dấu thời gian vào nhật ký trạng thái (#453), bỏ qua sửa trình khởi chạy khi đã tắt và bổ sung cảnh báo FAQ cho tự động chuyển tài khoản (#444)
- **ssh** Kéo dài thời gian chờ sau lỗi xác thực SSH lên 5 phút kèm hướng dẫn cấu hình khóa rõ hơn (#463)

</details>

<details>
<summary>Lịch sử Beta v2.20.0 (v2.20.0-beta.1 - v2.20.0-beta.23)</summary>

- **v2.20.0-beta.22 - beta.23**: Tương thích và hạn mức Antigravity 2.39.0, dịch màn hình khởi đầu 13 ngôn ngữ (#443), tùy chọn ẩn nút giọng nói (#447) và sửa dịch tiêu đề đoạn chat ghim mới (#420, #449).
- **v2.20.0-beta.20 - beta.21**: Đánh thức gốc cho tác nhân phụ (#437), khóa mô hình (#422), hợp nhất phát hiện ACP bên ngoài, chế độ ẩn riêng tư (PR #433), dự phòng kiểm tra cập nhật (#430) và tối ưu hiệu năng/macOS (#427, #432, #442).
- **v2.20.0-beta.16 - beta.19**: Giới hạn ngữ cảnh theo phiên (#417), giao thức bộ điều hợp (#406), thống kê Orca ACP (PR #413), đối chiếu biến thể định tuyến (#392, PR #402), nút làm mới gợi ý (PR #404) và cải thiện cập nhật Windows, proxy, thanh bên, SSH (#398, #399, #416, PR #418).
- **v2.20.0-beta.15**: Chuyển trình cập nhật Windows sang tập lệnh batch tĩnh giảm cảnh báo nhầm từ phần mềm diệt virus (#382, #396); sửa gỡ cài đặt khi thư mục bị khóa và **Mở bằng** (#394); giảm CPU nhàn rỗi khi dịch tiêu đề (#388), truyền dữ liệu theo khối (#387), khôi phục chú giải dàn ý (#390), thêm đếm ngược chuyển nhanh, ẩn hạn mức Claude / GPT (#393) và theo dõi biến thể định tuyến ở 13 ngôn ngữ (PR #391).
- **v2.20.0-beta.14**: Tắt mặc định báo cáo giai đoạn, tìm kiếm song song và giới hạn ngữ cảnh cho lần cài mới; thêm Claude Code CLI cục bộ (PR #372), thanh nhánh Git (PR #380), thống kê T3 Code ACP (PR #335), ảnh chụp hạn mức ngoại tuyến (#375), danh mục tiện ích đồng hành và xuất Markdown (#336, PR #343, #367, #373).
- **v2.20.0-beta.13**: Thêm đồng bộ WebDAV giai đoạn 1 cho cài đặt không chứa bí mật, chủ đề, từ điển và ghi chú tài khoản (PR #331), bộ chọn mô hình và mức độ suy luận nhiều cột thống nhất, tùy chọn theo dõi mô hình kiểm tra an toàn (#332), lời nhắc dịch tiêu đề tùy chỉnh (PR #329) và lời chào trang chủ 13 ngôn ngữ (PR #333); thích ứng với bố cục thanh bên Antigravity v2.38.0 và thêm nút khôi phục Sidecar (#338, #341, #351, #360).
- **v2.20.0-beta.12**: Cải thiện cô lập tiến trình cập nhật nóng trên Windows kèm tự động hoàn tác khi gián đoạn (#319); chuyển truy vấn chứng thực Windows khỏi luồng chính (#318); giảm lưu lượng đồng bộ SSH khi rảnh (#324); thêm huy hiệu hạn mức Codex cục bộ tùy chọn trong Tổng quan (#316); cập nhật nhóm theo dõi ở thanh bên với cỡ chữ gốc, giữ mục đã đọc và dòng con `/btw` (#315, #317, #321); thêm mẫu chủ đề CSS `pixel-mascots` tích hợp (#322).
- **v2.20.0-beta.11**: Gia cố xác minh tài khoản đang hoạt động và trì hoãn chuyển tài khoản trên macOS tới khi thoát ứng dụng (PR #300); nối nhóm theo dõi thanh bên vào menu chuột phải gốc (PR #302); thêm tham số ảnh và chế độ tạm thời cho tác nhân phụ Codex (#307); cải thiện dự đoán ở hội thoại dài (#306) và dịch tiêu đề (#304).
- **v2.20.0-beta.10**: Sửa lỗi lệch màu chế độ tối trong các chủ đề CSS tích hợp (#298); đồng bộ chế độ nhiều tài khoản với email đăng nhập thực tế kèm cảnh báo lệch chứng thực (PR #296); thêm phát hiện đứt luồng chỉ đọc và thông báo im lặng 90 giây (#297); sửa lỗi cắt xén cửa sổ nổi không viền trên Linux X11 (PR #236).
- **v2.20.0-beta.9**: Thêm vạch mốc nhịp độ hạn mức tuần 7 ngày cục bộ (#285); thêm xuất phiên Markdown một chạm (#282); thêm phím tắt tùy chỉnh cho cải thiện lời nhắc (#292); thêm mức tốc độ Codex (PR #295); giữ nguyên mục lục hội thoại gốc trên cửa sổ hẹp (#280).
- **v2.20.0-beta.8**: Mở rộng cửa sổ bật lên ngữ cảnh và tốc độ ở khung nhập với danh mục con thu gọn được, phân vị TTFT và tóm tắt thử lại (#264); thêm lọc chéo ở Tổng quan, liên kết đi sâu và thẻ phân bổ đặt cạnh nhau (#275).
- **v2.20.0-beta.7**: Tách dịch tóm tắt hoạt động thành công tắc riêng (#271); gia cố bộ nhớ đệm dịch và xem nguyên bản khi di chuột (#266 - #270); cải thiện nhóm kết nối proxy, xử lý dán bảng tạm cỡ lớn (1-32 MiB, PR #265), ghi bộ nhớ đệm thống kê và theo dõi `/btw` nền.
- **v2.20.0-beta.6**: Sửa lỗi nhận diện nhầm SSH từ xa trên cửa sổ cục bộ trong Xem trước Office, xem trước HTML và cải thiện lời nhắc (PR #251); thêm chọn nhóm hạn mức kích hoạt tự chuyển tài khoản (#250); thêm đường nền toàn chu vi cho quầng hạn mức khung nhập (#254).
- **v2.20.0-beta.5**: Cải thiện hiệu năng Xem trước Office với bảng tính và tài liệu lớn (#245); bổ sung phân tích nhật ký gia tăng, phân vị TTFT và tùy chọn nhóm hạn mức dùng chung cho đồng bộ đa thiết bị (#234, #237, PR #239).
- **v2.20.0-beta.4**: Nâng cấp chọn mô hình tác nhân phụ thành bộ chọn suy luận 3 cột (#228); thêm xem trước HTML cục bộ trong trình duyệt tích hợp (#233), đường xu hướng tỷ lệ trúng cache (PR #230), ngôn ngữ đích dịch riêng (PR #221) và giới hạn FPS hiệu ứng trên macOS (PR #226).
- **v2.20.0-beta.3**: Tự chuyển tệp cục bộ lớn hơn 20 MB khi dán thành tham chiếu gốc (PR #211); thêm tự mở rộng khối suy nghĩ, tự thu gọn thẻ công cụ MCP (#218) và tiền tố ngày tạo trên tiêu đề thanh bên (PR #216).
- **v2.20.0-beta.2**: Gắn nhãn nguồn sử dụng `App` và `CLI` (#208); thêm nhập mã OAuth thủ công dự phòng khi đăng nhập tài khoản (#195); thêm cải thiện lời nhắc khung nhập (PR #196) và xem trước Office ngoại tuyến (PR #164).
- **v2.20.0-beta.1**: Ra mắt trình quản lý CSS tùy chỉnh nhiều chủ đề với các mẫu Default, Warm paper và Morandi mineral, tệp riêng từng chủ đề và khôi phục mẫu.

</details>

<details>
<summary>Các bản Stable trước đó (v2.10.0 - v2.19.5)</summary>

- **v2.19.3 - v2.19.5**: Bổ sung tiếng Thái là ngôn ngữ giao diện thứ 13 và mở rộng tỷ giá trực tiếp lên 16 loại tiền tệ toàn cầu (PR #232); siết chặt chính sách thăm dò hạn mức nền (#231); sửa cài đặt dưới PowerShell ConstrainedLanguage và xác minh cập nhật trên Windows (#210, PR #213); cải thiện khởi chạy tác nhân phụ bất đồng bộ và theo dõi mô hình chưa định giá (#182, #183).
- **v2.19.0 - v2.19.2**: Thêm chuyển kênh Stable/Beta, trình sửa CSS tùy chỉnh (#184), tự động dịch tiêu đề (PR #175), phân bổ mức dùng theo dự án, hỗ trợ nhiều tài khoản qua SSH trên Linux (#170), nhóm theo dõi hội thoại đang chạy ở thanh bên và lối tắt mở trực tiếp trên Windows (#168).
- **v2.18.0**: Ra mắt tác nhân phụ bên ngoài (Powertools) giao tác vụ kho mã cục bộ qua MCP cho OpenAI Codex cục bộ hoặc nhà cung cấp tùy chỉnh với khung gắn cố định và không gian làm việc toàn màn hình.
- **v2.17.0 - v2.17.3**: Thêm dịch quá trình suy nghĩ, dự đoán ý định khung nhập, nhà cung cấp tùy chỉnh 4 giao thức, đồng bộ mức sử dụng đa thiết bị, tự phát hiện proxy cục bộ, đính kèm `.txt` khi dán văn bản dài, chỉ báo hạn mức vòng kép, quả cầu tiến độ 3D và hạch toán nén ngữ cảnh.
- **v2.15.0 - v2.16.14**: Sắp xếp lại Cài đặt thành các tab tìm kiếm được; gộp mức dùng `agy` CLI; thêm viền sáng khung nhập và thanh bên, tổng quan nhanh trên thanh tiêu đề, tìm kiếm toàn văn trong hộp tìm kiếm gốc, menu **Mở bằng >** động và 9 ngôn ngữ giao diện bổ sung.
- **v2.10.0 - v2.14.3**: Bổ sung tương thích Antigravity 2.32 - 2.35, chuyển đổi nhiều tài khoản, proxy không cần TUN, thống kê SSH từ xa, hỗ trợ WSL2, cập nhật trong ứng dụng có xác minh, phân nhánh phiên và sửa tin nhắn tại chỗ.

</details>

---

## Giấy phép và liên kết

- **Giấy phép**: [MIT License](../LICENSE)
- **Báo lỗi**: [GitHub Issues](https://github.com/WhiteBr1ck/agy-powertools/issues) (vui lòng kèm hệ điều hành, phiên bản Antigravity và phiên bản plugin)
- **Cộng đồng**: [LINUX DO](https://linux.do/)
