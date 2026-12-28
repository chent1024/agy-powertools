import fr from './fr.mjs';
import ja from './ja.mjs';
import ko from './ko.mjs';
import de from './de.mjs';
import es from './es.mjs';
import ru from './ru.mjs';
import vi from './vi.mjs';
import ptBR from './pt-BR.mjs';
import tr from './tr.mjs';
import th from './th.mjs';
import { safetyMonitorUiEntries } from './safety-monitor.mjs';
import { modelRoutingUiEntries } from './model-routing.mjs';
import { wave3UiEntries } from './wave3.mjs';
import { wave4UiEntries, homeScreenEntries } from './wave4.mjs';

export const LANGUAGE_LABELS = Object.freeze({
  "zh-CN": "简体中文",
  "zh-TW": "繁體中文",
  "en": "English",
  "fr": "Français",
  "ja": "日本語",
  "ko": "한국어",
  "de": "Deutsch",
  "es": "Español",
  "ru": "Русский",
  "vi": "Tiếng Việt",
  "pt-BR": "Português (Brasil)",
  "tr": "Türkçe",
  "th": "ไทย"
});
export const SUPPORTED_LANGUAGES = Object.freeze(Object.keys(LANGUAGE_LABELS));
const remoteStatsTranslations = {
  fr: 'Certaines statistiques sont indisponibles. Installez Node.js 22.13 ou une version ultérieure sur le serveur distant.',
  ja: '一部の統計を表示できません。リモートサーバーに Node.js 22.13 以降をインストールしてください。',
  ko: '일부 통계를 표시할 수 없습니다. 원격 서버에 Node.js 22.13 이상을 설치하세요.',
  de: 'Einige Statistiken sind nicht verfügbar. Installiere Node.js 22.13 oder neuer auf dem Remote-Server.',
  es: 'Algunas estadísticas no están disponibles. Instala Node.js 22.13 o una versión posterior en el servidor remoto.',
  ru: 'Некоторые статистические данные недоступны. Установите Node.js 22.13 или более новую версию на удалённом сервере.',
  vi: 'Một số số liệu thống kê không hiển thị được. Hãy cài Node.js 22.13 trở lên trên máy chủ từ xa.',
  'pt-BR': 'Algumas estatísticas estão indisponíveis. Instale o Node.js 22.13 ou posterior no servidor remoto.',
  tr: 'Bazı istatistikler görüntülenemiyor. Uzak sunucuya Node.js 22.13 veya daha yeni bir sürüm yükleyin.',
  th: 'แสดงสถิติบางส่วนไม่ได้ โปรดติดตั้ง Node.js 22.13 ขึ้นไปบนเซิร์ฟเวอร์ระยะไกล'
};
const predictRefreshMessages = [
  'Refresh suggestion',
  'Predict follow-up'
];
const predictRefreshTranslations = {
  fr: ['Autre suggestion', 'Suggérer la suite'],
  ja: ['別の提案を生成', '次の入力を予測'],
  ko: ['다른 제안 받기', '다음 입력 예측'],
  de: ['Anderen Vorschlag erzeugen', 'Nächste Eingabe vorschlagen'],
  es: ['Otra sugerencia', 'Predecir siguiente mensaje'],
  ru: ['Другой вариант', 'Предложить продолжение'],
  vi: ['Đổi gợi ý khác', 'Dự đoán câu tiếp theo'],
  'pt-BR': ['Outra sugestão', 'Prever próxima mensagem'],
  tr: ['Başka öneri üret', 'Sonraki mesajı tahmin et'],
  th: ['สุ่มคำแนะนำใหม่', 'คาดเดาข้อความถัดไป']
};
const accountSwitchMessages = [
  'Restore previous account',
  'Account switch failed',
  'An account switch is in progress',
  'After restarting, Antigravity could not confirm that you were signed in to the selected account. Powertools kept your saved credentials. Check which account is active and try again.',
  'The target account could not be confirmed in time. Check the current login and retry.',
  'The restart did not complete the account switch. Check the current login and retry.',
  'The target account will be checked after startup',
  'Account switch confirmed',
  'The account switch failed. You’re still signed in to a different account. Check which account is active and try again.',
  'System credential does not match active UI account; auto sync paused to protect local credentials',
  'Missing or mismatched system credential detected; auto sync paused to protect local credentials',
  'Powertools stopped the account switch because another process may update your credentials. Close the process (for example, the agy CLI or another editor’s language_server) and try again.',
  'Powertools could not switch accounts because another process locked app_storage.json or the credential scope files. Close the application using those files and try again.',
  'Powertools could not close Antigravity or language_server because it was running as Administrator. Close it manually and try switching accounts again.',
  'Powertools could not verify the credentials it just saved. Another tool may have overwritten them. Close any tools that manage these credentials and try again.'
];
const accountSwitchTranslations = {
  fr: [
    'Restaurer le compte précédent',
    'Échec du changement de compte', 'Changement de compte en cours',
    'Le compte cible n’a pas été confirmé après le redémarrage. Les identifiants ont été conservés. Vérifiez la session et réessayez.',
    'Le compte cible n’a pas été confirmé à temps. Vérifiez la session et réessayez.',
    'Le redémarrage n’a pas terminé le changement de compte. Vérifiez la session et réessayez.',
    'Le compte cible sera vérifié après le démarrage', 'Changement de compte confirmé',
    'Le dernier changement de compte n’a pas pris effet ; la session actuelle ne correspond pas au compte cible',
    'Les identifiants système ne correspondent pas au compte actif dans l’interface ; synchronisation automatique suspendue pour protéger les identifiants locaux',
    'Identifiants système manquants ou incohérents ; synchronisation automatique suspendue pour protéger les identifiants locaux',
    'Le dernier changement de compte a été interrompu car un processus externe d’écriture d’identifiants (tel que agy CLI ou un language_server d’un autre éditeur) était encore actif. Fermez-le et réessayez',
    'Le dernier changement de compte n’a pas pu mettre à jour app_storage.json ou le cache d’identifiants car un autre processus les verrouille. Fermez l’outil en conflit et réessayez',
    'Le dernier changement de compte a été interrompu car un processus Antigravity ou language_server exécuté en tant qu’administrateur n’a pas pu être fermé. Quittez-le manuellement et réessayez',
    'Le dernier changement de compte a échoué lors de la vérification après écriture des identifiants système (probablement écrasés par un CLI ou un outil externe). Fermez les outils en conflit et réessayez'
  ],
  ja: [
    '前回正常に使えたアカウントを復元',
    'アカウントを切り替えられませんでした', 'アカウントを切り替えています',
    '再起動後に切り替え先のアカウントを確認できませんでした。保存済みの認証情報は保持されています。現在のログインを確認して再試行してください。',
    '制限時間内に切り替え先のアカウントを確認できませんでした。現在のログインを確認して再試行してください。',
    '再起動でアカウントの切り替えが完了しませんでした。現在のログインを確認して再試行してください。',
    '起動後に切り替え先のアカウントを確認します', 'アカウントの切り替えを確認しました',
    '前回のアカウント切り替えが反映されませんでした。現在のログインと切り替え先が一致しません',
    'システムの認証情報が現在のUI上のアカウントと一致しないため、ローカル認証情報を保護するため自動同期を一時停止しました',
    'システムの認証情報が見つからないか現在のUIアカウントと一致しないため、ローカル認証情報を保護するため自動同期を一時停止しました',
    '外部の認証情報書き込みプロセス (agy CLI や他エディタ拡張の language_server など) が実行中のため、前回のアカウント切り替えを中止しました。終了してから再試行してください',
    'app_storage.json または認証スコープファイルが他のプロセスにロックされているため、前回のアカウント切り替えを反映できませんでした。競合するツールを閉じて再試行してください',
    '管理者権限で実行中の Antigravity または language_server プロセスを終了できなかったため、前回のアカウント切り替えを中止しました。手動で終了してから再試行してください',
    'システム認証情報の書き込み直後の照合に失敗しました (外部 CLI やツールに上書きされた可能性があります)。競合するツールを閉じて再試行してください'
  ],
  ko: [
    '이전에 정상 사용한 계정 복원',
    '계정 전환 실패', '계정 전환 진행 중',
    '다시 시작한 후 대상 계정을 확인하지 못했습니다. 저장된 자격 증명은 유지됩니다. 현재 로그인을 확인하고 다시 시도하세요.',
    '제한 시간 내에 대상 계정을 확인하지 못했습니다. 현재 로그인을 확인하고 다시 시도하세요.',
    '다시 시작했지만 계정 전환을 완료하지 못했습니다. 현재 로그인을 확인하고 다시 시도하세요.',
    '시작한 후 대상 계정을 확인합니다', '계정 전환 확인 완료',
    '마지막 계정 전환이 적용되지 않았습니다. 현재 로그인이 대상 계정과 일치하지 않습니다',
    '시스템 자격 증명이 현재 UI 계정과 일치하지 않아 로컬 자격 증명을 보호하기 위해 자동 동기화를 일시 중지했습니다',
    '시스템 자격 증명이 없거나 현재 UI 계정과 일치하지 않아 로컬 자격 증명을 보호하기 위해 자동 동기화를 일시 중지했습니다',
    '외부 자격 증명 쓰기 프로세스(agy CLI 또는 다른 에디터 확장의 language_server 등)가 아직 실행 중이어서 마지막 계정 전환이 중단되었습니다. 종료한 뒤 다시 시도하세요',
    '다른 프로세스가 app_storage.json 또는 자격 증명 범위 파일을 잠그고 있어 마지막 계정 전환을 적용하지 못했습니다. 충돌하는 도구를 닫고 다시 시도하세요',
    '관리자 권한으로 실행 중인 Antigravity 또는 language_server 프로세스를 닫을 수 없어 마지막 계정 전환이 중단되었습니다. 수동으로 종료한 뒤 다시 시도하세요',
    '시스템 자격 증명 쓰기 직후 검증에 실패했습니다(외부 CLI 또는 도구에 의해 덮어쓰였을 수 있음). 충돌하는 도구를 닫고 다시 시도하세요'
  ],
  de: [
    'Vorheriges Konto wiederherstellen',
    'Kontowechsel fehlgeschlagen', 'Kontowechsel läuft',
    'Das Zielkonto wurde nach dem Neustart nicht bestätigt. Gespeicherte Anmeldedaten blieben erhalten. Prüfe die aktuelle Anmeldung und versuche es erneut.',
    'Das Zielkonto wurde nicht rechtzeitig bestätigt. Prüfe die aktuelle Anmeldung und versuche es erneut.',
    'Der Neustart hat den Kontowechsel nicht abgeschlossen. Prüfe die aktuelle Anmeldung und versuche es erneut.',
    'Das Zielkonto wird nach dem Start geprüft', 'Kontowechsel bestätigt',
    'Der letzte Kontowechsel ist nicht wirksam geworden; die aktuelle Anmeldung stimmt nicht mit dem Zielkonto überein',
    'Die Systemanmeldedaten stimmen nicht mit dem aktiven UI-Konto überein; automatische Synchronisierung zum Schutz lokaler Anmeldedaten pausiert',
    'Fehlende oder abweichende Systemanmeldedaten erkannt; automatische Synchronisierung zum Schutz lokaler Anmeldedaten pausiert',
    'Der letzte Kontowechsel wurde abgebrochen, weil ein externer Anmeldedaten-Schreibprozess (z. B. agy CLI oder ein language_server einer anderen Editor-Erweiterung) noch lief. Schließe ihn und versuche es erneut',
    'Der letzte Kontowechsel konnte app_storage.json oder Anmeldedaten-Bereichsdateien nicht aktualisieren, weil ein anderer Prozess sie sperrt. Schließe das blockierende Tool und versuche es erneut',
    'Der letzte Kontowechsel wurde abgebrochen, weil ein mit Administratorrechten ausgeführter Antigravity- oder language_server-Prozess nicht beendet werden konnte. Beende ihn manuell und versuche es erneut',
    'Beim letzten Kontowechsel schlug die Rückleseprüfung der Systemanmeldedaten fehl (wahrscheinlich durch eine externe CLI oder ein Tool überschrieben). Schließe konfligierende Tools und versuche es erneut'
  ],
  es: [
    'Restaurar la cuenta anterior',
    'No se pudo cambiar de cuenta', 'Cambio de cuenta en curso',
    'No se confirmó la cuenta de destino tras reiniciar. Se conservaron las credenciales guardadas. Comprueba la sesión actual e inténtalo de nuevo.',
    'No se confirmó la cuenta de destino a tiempo. Comprueba la sesión actual e inténtalo de nuevo.',
    'El reinicio no completó el cambio de cuenta. Comprueba la sesión actual e inténtalo de nuevo.',
    'La cuenta de destino se comprobará después del inicio', 'Cambio de cuenta confirmado',
    'El último cambio de cuenta no surtió efecto; la sesión actual no coincide con la cuenta de destino',
    'La credencial del sistema no coincide con la cuenta activa de la interfaz; se pausó la sincronización automática para proteger las credenciales locales',
    'Se detectó una credencial del sistema ausente o distinta a la cuenta de la interfaz; se pausó la sincronización automática para proteger las credenciales locales',
    'El último cambio de cuenta se canceló porque un proceso externo de escritura de credenciales (como agy CLI o un language_server de otra extensión de editor) seguía en ejecución. Ciérralo e inténtalo de nuevo',
    'El último cambio de cuenta no pudo actualizar app_storage.json o los archivos de ámbito de credenciales porque otro proceso los mantiene bloqueados. Cierra la herramienta en conflicto e inténtalo de nuevo',
    'El último cambio de cuenta se canceló porque no se pudo cerrar un proceso Antigravity o language_server ejecutado como Administrador. Ciérralo manualmente e inténtalo de nuevo',
    'El último cambio de cuenta falló en la verificación posterior a la escritura de credenciales del sistema (probablemente sobrescritas por una CLI o herramienta externa). Cierra las herramientas en conflicto e inténtalo de nuevo'
  ],
  ru: [
    'Восстановить предыдущий аккаунт',
    'Не удалось сменить аккаунт', 'Выполняется смена аккаунта',
    'После перезапуска целевой аккаунт не подтверждён. Сохранённые данные для входа не удалены. Проверьте текущий аккаунт и повторите попытку.',
    'Не удалось вовремя подтвердить целевой аккаунт. Проверьте текущий аккаунт и повторите попытку.',
    'Смена аккаунта после перезапуска не завершилась. Проверьте текущий аккаунт и повторите попытку.',
    'Целевой аккаунт будет проверен после запуска', 'Смена аккаунта подтверждена',
    'Предыдущая смена аккаунта не сработала; текущий вход не совпадает с целевым аккаунтом',
    'Системные учётные данные не совпадают с активным аккаунтом в интерфейсе; автосинхронизация приостановлена для защиты локальных данных',
    'Системные учётные данные отсутствуют или не совпадают с аккаунтом в интерфейсе; автосинхронизация приостановлена для защиты локальных данных',
    'Предыдущая смена аккаунта была прервана, так как внешний процесс записи учётных данных (например, agy CLI или language_server расширения другого редактора) всё ещё работал. Закройте его и повторите попытку',
    'Предыдущая смена аккаунта не смогла обновить app_storage.json или файлы области учётных данных, так как они заблокированы другим процессом. Закройте конфликтующую программу и повторите попытку',
    'Предыдущая смена аккаунта была прервана, так как процесс Antigravity или language_server с правами администратора не удалось закрыть. Завершите его вручную и повторите попытку',
    'Предыдущая смена аккаунта не прошла проверку чтения системных учётных данных после записи (вероятно, они были перезаписаны внешней CLI или утилитой). Закройте конфликтующие утилиты и повторите попытку'
  ],
  vi: [
    'Khôi phục tài khoản trước đó',
    'Không thể chuyển tài khoản', 'Đang chuyển tài khoản',
    'Không xác nhận được tài khoản đích sau khi khởi động lại. Thông tin đăng nhập đã lưu vẫn được giữ. Hãy kiểm tra phiên đăng nhập rồi thử lại.',
    'Không xác nhận được tài khoản đích trong thời hạn. Hãy kiểm tra phiên đăng nhập rồi thử lại.',
    'Khởi động lại chưa hoàn tất việc chuyển tài khoản. Hãy kiểm tra phiên đăng nhập rồi thử lại.',
    'Tài khoản đích sẽ được kiểm tra sau khi khởi động', 'Đã xác nhận chuyển tài khoản',
    'Lần chuyển tài khoản trước chưa có hiệu lực; phiên đăng nhập hiện tại không khớp với tài khoản đích',
    'Thông tin xác thực hệ thống không khớp với tài khoản đang hiển thị trên giao diện; đã tạm dừng tự động đồng bộ để bảo vệ thông tin xác thực cục bộ',
    'Không tìm thấy thông tin xác thực hệ thống hoặc không khớp với tài khoản đang hiển thị; đã tạm dừng tự động đồng bộ để bảo vệ thông tin xác thực cục bộ',
    'Lần chuyển tài khoản trước đã bị hủy vì tiến trình ghi thông tin xác thực bên ngoài (như agy CLI hoặc language_server từ tiện ích trình soạn thảo khác) vẫn đang chạy. Hãy đóng tiến trình đó rồi thử lại',
    'Lần chuyển tài khoản trước không thể cập nhật app_storage.json hoặc tệp phạm vi xác thực vì đang bị tiến trình khác khóa. Hãy đóng công cụ xung đột rồi thử lại',
    'Lần chuyển tài khoản trước đã bị hủy vì không thể đóng tiến trình Antigravity hoặc language_server chạy bằng quyền Quản trị viên. Hãy thoát thủ công rồi thử lại',
    'Lần chuyển tài khoản trước không vượt qua bước kiểm tra đọc lại thông tin xác thực hệ thống (có thể đã bị CLI hoặc công cụ bên ngoài ghi đè). Hãy đóng các công cụ xung đột rồi thử lại'
  ],
  'pt-BR': [
    'Restaurar conta anterior',
    'Falha ao trocar de conta', 'Troca de conta em andamento',
    'A conta de destino não foi confirmada após reiniciar. As credenciais salvas foram mantidas. Confira a sessão atual e tente novamente.',
    'A conta de destino não foi confirmada a tempo. Confira a sessão atual e tente novamente.',
    'A reinicialização não concluiu a troca de conta. Confira a sessão atual e tente novamente.',
    'A conta de destino será verificada após a inicialização', 'Troca de conta confirmada',
    'A última troca de conta não entrou em vigor; o login atual não corresponde à conta de destino',
    'A credencial do sistema não corresponde à conta ativa na interface; sincronização automática pausada para proteger as credenciais locais',
    'Credencial do sistema ausente ou divergente detectada; sincronização automática pausada para proteger as credenciais locais',
    'A última troca de conta foi interrompida porque um processo externo de gravação de credenciais (como agy CLI ou um language_server de outra extensão de editor) ainda estava em execução. Feche-o e tente novamente',
    'A última troca de conta não pôde atualizar app_storage.json ou os arquivos de escopo de credenciais porque outro processo os bloqueou. Feche a ferramenta em conflito e tente novamente',
    'A última troca de conta foi interrompida porque um processo Antigravity ou language_server executado como Administrador não pôde ser fechado. Encerre-o manualmente e tente novamente',
    'A última troca de conta falhou na verificação pós-gravação das credenciais do sistema (provavelmente sobrescritas por uma CLI ou ferramenta externa). Feche as ferramentas em conflito e tente novamente'
  ],
  tr: [
    'Önceki hesabı geri yükle',
    'Hesap değiştirilemedi', 'Hesap değiştiriliyor',
    'Yeniden başlatmadan sonra hedef hesap doğrulanamadı. Kayıtlı kimlik bilgileri korundu. Mevcut oturumu kontrol edip tekrar deneyin.',
    'Hedef hesap zamanında doğrulanamadı. Mevcut oturumu kontrol edip tekrar deneyin.',
    'Yeniden başlatma hesap değişikliğini tamamlamadı. Mevcut oturumu kontrol edip tekrar deneyin.',
    'Hedef hesap başlangıçtan sonra kontrol edilecek', 'Hesap değişikliği doğrulandı',
    'Son hesap değişikliği uygulanmadı; mevcut oturum hedef hesapla eşleşmiyor',
    'Sistem kimlik bilgisi etkin arayüz hesabıyla eşleşmiyor; yerel kimlik bilgilerini korumak için otomatik eşitleme duraklatıldı',
    'Eksik veya uyuşmayan sistem kimlik bilgisi algılandı; yerel kimlik bilgilerini korumak için otomatik eşitleme duraklatıldı',
    'Harici bir kimlik bilgisi yazma işlemi (agy CLI veya başka bir düzenleyici eklentisinin language_server işlemi gibi) hala çalıştığı için son hesap değişikliği iptal edildi. Kapatıp tekrar deneyin',
    'Başka bir işlem kilitlediği için son hesap değişikliği app_storage.json veya kimlik bilgisi kapsam dosyalarını güncelleyemedi. Çakışan aracı kapatıp tekrar deneyin',
    'Yönetici olarak çalışan bir Antigravity veya language_server işlemi kapatılamadığı için son hesap değişikliği iptal edildi. Manuel olarak kapatıp tekrar deneyin',
    'Son hesap değişikliği sistem kimlik bilgisi geri okuma doğrulamasını geçemedi (muhtemelen harici bir CLI veya araç tarafından üzerine yazıldı). Çakışan araçları kapatıp tekrar deneyin'
  ],
  th: [
    'กู้คืนบัญชีก่อนหน้า',
    'สลับบัญชีไม่สำเร็จ', 'กำลังสลับบัญชี',
    'ไม่สามารถยืนยันบัญชีปลายทางหลังรีสตาร์ท ข้อมูลรับรองที่บันทึกไว้ยังคงอยู่ กรุณาตรวจสอบการเข้าสู่ระบบปัจจุบันแล้วลองใหม่',
    'ไม่สามารถยืนยันบัญชีปลายทางได้ทันเวลา กรุณาตรวจสอบการเข้าสู่ระบบปัจจุบันแล้วลองใหม่',
    'การรีสตาร์ทไม่ได้ทำการสลับบัญชีให้เสร็จสมบูรณ์ กรุณาตรวจสอบการเข้าสู่ระบบปัจจุบันแล้วลองใหม่',
    'จะตรวจสอบบัญชีปลายทางหลังเปิดแอป', 'ยืนยันการสลับบัญชีแล้ว',
    'การสลับบัญชีครั้งล่าสุดยังไม่มีผล การเข้าสู่ระบบปัจจุบันไม่ตรงกับบัญชีปลายทาง',
    'ข้อมูลรับรองระบบไม่ตรงกับบัญชีที่แสดงบนหน้าจอ จึงหยุดการซิงค์อัตโนมัติชั่วคราวเพื่อปกป้องข้อมูลรับรองในเครื่อง',
    'ไม่พบข้อมูลรับรองระบบหรือไม่ตรงกับบัญชีที่แสดงบนหน้าจอ จึงหยุดการซิงค์อัตโนมัติชั่วคราวเพื่อปกป้องข้อมูลรับรองในเครื่อง',
    'ยกเลิกการสลับบัญชีครั้งล่าสุดเนื่องจากยังมีโปรเซสเขียนข้อมูลรับรองภายนอก (เช่น agy CLI หรือ language_server จากส่วนขยายของเอดิเตอร์อื่น) ทำงานอยู่ กรุณาปิดแล้วลองใหม่',
    'การสลับบัญชีครั้งล่าสุดไม่สามารถอัปเดต app_storage.json หรือไฟล์ขอบเขตข้อมูลรับรองได้เนื่องจากถูกโปรเซสอื่นล็อกไว้ กรุณาปิดเครื่องมือที่ขัดแย้งแล้วลองใหม่',
    'ยกเลิกการสลับบัญชีครั้งล่าสุดเนื่องจากไม่สามารถปิดโปรเซส Antigravity หรือ language_server ที่รันด้วยสิทธิ์ผู้ดูแลระบบได้ กรุณาปิดด้วยตนเองแล้วลองใหม่',
    'การสลับบัญชีครั้งล่าสุดตรวจสอบข้อมูลรับรองระบบหลังเขียนไม่ผ่าน (อาจถูก CLI หรือเครื่องมือภายนอกเขียนทับ) กรุณาปิดเครื่องมือที่ขัดแย้งแล้วลองใหม่'
  ]
};
const streamStallMessages = [
  'Stream stall timeout (EOF/Idle)',
  'Possible stream stall',
  'Possible stall',
  'Stream stall',
  'Stream stall events',
  'No new output or progress for over 90 seconds. The model may still be thinking, or the connection may have dropped. Powertools won’t cancel the request automatically. You can stop it and try again.',
  'Upstream stream connection dropped or hit the 10m idle timeout'
];
const streamStallTranslations = {
  fr: [
    'Expiration du flux (EOF/Idle)',
    'Interruption possible du flux',
    'Blocage possible',
    'Flux interrompu',
    'Interruptions de flux',
    'Aucune nouvelle sortie ni etape detectee depuis plus de 90 s ; reflexion longue ou coupure du flux amont. Powertools n interrompt jamais les requetes natives ; arretez et reessayez manuellement si besoin.',
    'La connexion de flux amont a ete coupee ou a atteint le delai d inactivite de 10 min'
  ],
  ja: [
    'ストリーム中断タイムアウト (EOF/Idle)',
    'ストリーム中断の可能性',
    '中断の可能性',
    'ストリーム中断',
    'ストリーム中断回数',
    '90 秒以上新しい出力やステップの進行が検出されていません。長い思考中または上流ストリーム切断の可能性があります。Powertools はネイティブ処理を自動中断しないため、必要に応じて手動で停止して再試行してください。',
    '上流ストリーム接続が予期せず切断されたか、10 分のアイドルタイムアウトに達しました'
  ],
  ko: [
    '스트림 중단 시간 초과 (EOF/Idle)',
    '스트림 중단 의심',
    '중단 의심',
    '스트림 중단',
    '스트림 중단 횟수',
    '90초 이상 새 출력이나 단계 진행이 감지되지 않았습니다. 긴 추론 중이거나 상위 스트림 끊김일 수 있습니다. Powertools는 네이티브 요청을 자동 취소하지 않으므로 필요 시 수동으로 중지 후 다시 시도하세요.',
    '상위 스트림 연결이 예기치 않게 끊겼거나 10분 유휴 시간 초과에 도달했습니다'
  ],
  de: [
    'Stream-Abbruch-Zeitueberschreitung (EOF/Idle)',
    'Moeglicher Stream-Abbruch',
    'Moeglicher Abbruch',
    'Stream-Abbruch',
    'Stream-Abbrueche',
    'Seit ueber 90 s keine neue Ausgabe oder Schrittfolge erkannt; moeglicherweise langes Denken oder ein abgebrochener Upstream-Stream. Powertools bricht native Anfragen nie automatisch ab; bei Bedarf manuell stoppen und erneut senden.',
    'Upstream-Stream-Verbindung unterbrochen oder 10-Minuten-Leerlauflimit erreicht'
  ],
  es: [
    'Tiempo agotado por corte de flujo (EOF/Idle)',
    'Posible corte de flujo',
    'Posible corte',
    'Corte de flujo',
    'Cortes de flujo',
    'No se detecta nueva salida ni avance de pasos desde hace mas de 90 s; puede ser pensamiento largo o un corte del flujo superior. Powertools nunca cancela solicitudes nativas automaticamente; detenga y reintente manualmente si lo necesita.',
    'La conexion de flujo superior se corto inesperadamente o alcanzo el limite de inactividad de 10 min'
  ],
  ru: [
    'Таймаут обрыва потока (EOF/Idle)',
    'Возможный обрыв потока',
    'Возможный обрыв',
    'Обрыв потока',
    'Обрывы потока',
    'Более 90 с нет нового вывода или шагов; возможно долгое размышление или обрыв внешнего потока. Powertools никогда не отменяет нативные запросы автоматически; при необходимости остановите и повторите вручную.',
    'Внешнее потоковое соединение прервалось или достигло 10-минутного таймаута простоя'
  ],
  vi: [
    'Het thoi gian do dut luong (EOF/Idle)',
    'Nghi ngo dut luong im lang',
    'Nghi dut luong',
    'Dut luong',
    'So lan dut luong',
    'Hon 90 giay khong co dau ra hoac buoc moi; co the dang suy luan lau hoac dut luong proxy. Powertools khong tu dong huy yeu cau goc; hay dung va thu lai thu cong neu can.',
    'Ket noi luong nguon bi ngat dot ngot hoac cham gioi han cho 10 phut'
  ],
  'pt-BR': [
    'Tempo limite por queda de fluxo (EOF/Idle)',
    'Possivel queda de fluxo',
    'Possivel queda',
    'Queda de fluxo',
    'Quedas de fluxo',
    'Nenhuma nova saida ou etapa detectada ha mais de 90 s; pode ser raciocinio longo ou queda do fluxo. O Powertools nunca cancela requisicoes nativas automaticamente; pare e tente novamente manualmente se precisar.',
    'Conexao de fluxo interrompida inesperadamente ou atingiu o limite ocioso de 10 min'
  ],
  tr: [
    'Akis kesintisi zaman asimi (EOF/Idle)',
    'Olasi akis kesintisi',
    'Olasi kesinti',
    'Akis kesintisi',
    'Akis kesintileri',
    '90 saniyeden uzun suredir yeni cikti veya adim algilanmadi; uzun dusunme veya ust akis kopmasi olabilir. Powertools yerel istekleri asla otomatik iptal etmez; gerekirse elle durdurup yeniden deneyin.',
    'Ust akis baglantisi beklenmedik sekilde koptu veya 10 dakikalik bos kalma suresine ulasti'
  ],
  th: [
    'หมดเวลาเนื่องจากสตรีมขาดช่วง (EOF/Idle)',
    'อาจเกิดสตรีมค้างเงียบ',
    'อาจสตรีมค้าง',
    'สตรีมขาดช่วง',
    'จำนวนครั้งที่สตรีมขาดช่วง',
    'ไม่พบข้อความหรือขั้นตอนใหม่เกิน 90 วินาที อาจกำลังคิดนานหรือสตรีมต้นทางหลุด Powertools จะไม่ยกเลิกคำขอเดิมโดยอัตโนมัติ หากจำเป็นให้หยุดและลองใหม่ด้วยตนเอง',
    'การเชื่อมต่อสตรีมต้นทางหลุดกะทันหันหรือครบเวลาว่าง 10 นาที'
  ]
};
const convContextMenuMessages = [
  'Rename conversation',
  'Delete conversation',
  'Delete this conversation permanently? This action cannot be undone.',
  'Copy conversation name',
  'Copy conversation ID',
  'Failed to update unread status'
];
const convContextMenuTranslations = {
  fr: [
    'Renommer la conversation',
    'Supprimer la conversation',
    'Supprimer definitivement cette conversation ? Cette action est irreversible.',
    'Copier le nom de la conversation',
    'Copier l ID de la conversation',
    'Echec de la mise a jour du statut non lu'
  ],
  ja: [
    '会話の名前を変更',
    '会話を削除',
    'この会話を完全に削除しますか？この操作は取り消せません。',
    '会話名をコピー',
    '会話 ID をコピー',
    '未読状態の更新に失敗しました'
  ],
  ko: [
    '대화 이름 변경',
    '대화 삭제',
    '이 대화를 영구적으로 삭제하시겠습니까? 이 작업은 되돌릴 수 없습니다.',
    '대화 이름 복사',
    '대화 ID 복사',
    '읽지 않음 상태를 업데이트하지 못했습니다'
  ],
  de: [
    'Unterhaltung umbenennen',
    'Unterhaltung loeschen',
    'Diese Unterhaltung dauerhaft loeschen? Diese Aktion kann nicht rueckgaengig gemacht werden.',
    'Unterhaltungsnamen kopieren',
    'Unterhaltungs-ID kopieren',
    'Ungelesen-Status konnte nicht aktualisiert werden'
  ],
  es: [
    'Renombrar conversacion',
    'Eliminar conversacion',
    'Eliminar esta conversacion permanentemente? Esta accion no se puede deshacer.',
    'Copiar nombre de la conversacion',
    'Copiar ID de la conversacion',
    'No se pudo actualizar el estado de no leido'
  ],
  ru: [
    'Переименовать диалог',
    'Удалить диалог',
    'Удалить этот диалог навсегда? Это действие нельзя отменить.',
    'Копировать название диалога',
    'Копировать ID диалога',
    'Не удалось обновить статус непрочитанного'
  ],
  vi: [
    'Doi ten cuoc tro chuyen',
    'Xoa cuoc tro chuyen',
    'Xoa vinh vien cuoc tro chuyen nay? Hanh dong nay khong the hoan tac.',
    'Sao chep ten cuoc tro chuyen',
    'Sao chep ID cuoc tro chuyen',
    'Khong the cap nhat trang thai chua doc'
  ],
  'pt-BR': [
    'Renomear conversa',
    'Excluir conversa',
    'Excluir esta conversa permanentemente? Esta acao nao pode ser desfeita.',
    'Copiar nome da conversa',
    'Copiar ID da conversa',
    'Falha ao atualizar o status de nao lida'
  ],
  tr: [
    'Sohbeti yeniden adlandir',
    'Sohbeti sil',
    'Bu sohbet kalici olarak silinsin mi? Bu islem geri alinamaz.',
    'Sohbet adini kopyala',
    'Sohbet kimligini kopyala',
    'Okunmadi durumu guncellenemedi'
  ],
  th: [
    'เปลี่ยนชื่อการสนทนา',
    'ลบการสนทนา',
    'ลบการสนทนานี้อย่างถาวรหรือไม่ การดำเนินการนี้ไม่สามารถย้อนกลับได้',
    'คัดลอกชื่อการสนทนา',
    'คัดลอกรหัสการสนทนา',
    'อัปเดตสถานะยังไม่ได้อ่านไม่สำเร็จ'
  ]
};
const accountVerifyMessages = [
  'Window account',
  'Use current account',
  'Write the current window account’s saved credentials to the system',
  'This replaces the system credential with the saved credentials for the current window account.',
  'Powertools automatically quarantined the saved credentials because they matched a different account. Remove the selected account or click "Add account" to sign in again.',
  'The window account could not be verified. Live quota is paused.'
];
const accountVerifyTranslations = {
  fr: [
    'Compte de cette fenêtre',
    'Utiliser le compte actuel',
    'Réécrire les identifiants enregistrés du compte de cette fenêtre dans le système',
    'Les identifiants enregistrés du compte de cette fenêtre remplaceront les identifiants système.',
    'Les identifiants du compte cible ont ouvert une session sur un autre compte et ont été automatiquement mis en quarantaine. Supprimez le compte cible ou reconnectez-vous via « Ajouter un compte ».',
    'Le compte de cette fenêtre n’a pas pu être vérifié. Le suivi du quota en temps réel est suspendu.'
  ],
  ja: [
    'このウィンドウのアカウント',
    '現在のアカウントを使用',
    'このウィンドウのアカウントの保存済み認証情報をシステムに書き戻す',
    'システムの認証情報を、このウィンドウのアカウントの保存済み認証情報で置き換えます。',
    '切り替え先の認証情報で別のアカウントにログインしたため、その認証情報を自動的に隔離しました。切り替え先のアカウントを削除するか、「アカウントを追加」から再ログインしてください。',
    'このウィンドウのアカウントを確認できませんでした。リアルタイムの利用枠更新を一時停止しています。'
  ],
  ko: [
    '이 창의 계정',
    '현재 계정 사용',
    '이 창의 계정에 저장된 자격 증명을 시스템에 다시 쓰기',
    '시스템 자격 증명을 이 창의 계정에 저장된 자격 증명으로 바꿉니다.',
    '대상 계정의 자격 증명으로 다른 계정에 로그인하여 해당 자격 증명을 자동으로 격리했습니다. 대상 계정을 삭제하거나 ‘계정 추가’에서 다시 로그인하세요.',
    '이 창의 계정을 확인할 수 없습니다. 실시간 할당량 업데이트를 일시 중지했습니다.'
  ],
  de: [
    'Konto dieses Fensters',
    'Aktuelles Konto verwenden',
    'Gespeicherte Anmeldedaten des Kontos in diesem Fenster ins System zurückschreiben',
    'Die Systemanmeldedaten werden durch die gespeicherten Anmeldedaten des Kontos in diesem Fenster ersetzt.',
    'Die Anmeldedaten des Zielkontos führten zur Anmeldung bei einem anderen Konto und wurden automatisch unter Quarantäne gestellt. Entferne das Zielkonto oder melde dich über „Konto hinzufügen“ erneut an.',
    'Das Konto dieses Fensters konnte nicht bestätigt werden. Die Live-Aktualisierung des Kontingents ist pausiert.'
  ],
  es: [
    'Cuenta de esta ventana',
    'Usar la cuenta actual',
    'Volver a guardar en el sistema las credenciales de la cuenta de esta ventana',
    'Las credenciales guardadas de la cuenta de esta ventana reemplazarán las credenciales del sistema.',
    'Las credenciales de la cuenta de destino iniciaron sesión en otra cuenta y se pusieron en cuarentena automáticamente. Elimina la cuenta de destino o vuelve a iniciar sesión mediante «Agregar cuenta».',
    'No se pudo verificar la cuenta de esta ventana. Se ha pausado la actualización de la cuota en tiempo real.'
  ],
  ru: [
    'Аккаунт этого окна',
    'Использовать текущий аккаунт',
    'Записать сохранённые учётные данные аккаунта этого окна в систему',
    'Сохранённые учётные данные аккаунта этого окна заменят системные учётные данные.',
    'Учётные данные целевого аккаунта привели ко входу в другой аккаунт и были автоматически изолированы. Удалите целевой аккаунт или войдите в него заново через «Добавить аккаунт».',
    'Не удалось подтвердить аккаунт этого окна. Обновление квоты в реальном времени приостановлено.'
  ],
  vi: [
    'Tài khoản của cửa sổ này',
    'Dùng tài khoản hiện tại',
    'Ghi lại thông tin đăng nhập đã lưu của tài khoản trong cửa sổ này vào hệ thống',
    'Thông tin đăng nhập đã lưu của tài khoản trong cửa sổ này sẽ thay thế thông tin đăng nhập của hệ thống.',
    'Thông tin đăng nhập của tài khoản đích đã đăng nhập vào tài khoản khác và tự động bị cách ly. Hãy xóa tài khoản đích hoặc đăng nhập lại qua «Thêm tài khoản».',
    'Không thể xác minh tài khoản của cửa sổ này. Đã tạm dừng cập nhật hạn mức theo thời gian thực.'
  ],
  'pt-BR': [
    'Conta desta janela',
    'Usar a conta atual',
    'Gravar no sistema as credenciais salvas da conta desta janela',
    'As credenciais salvas da conta desta janela substituirão as credenciais do sistema.',
    'As credenciais da conta de destino iniciaram sessão em outra conta e foram isoladas automaticamente. Remova a conta de destino ou entre novamente em «Adicionar conta».',
    'Não foi possível verificar a conta desta janela. A atualização da cota em tempo real está pausada.'
  ],
  tr: [
    'Bu pencerenin hesabı',
    'Mevcut hesabı kullan',
    'Bu pencerenin hesabına ait kayıtlı kimlik bilgilerini sisteme yeniden yaz',
    'Bu pencerenin hesabına ait kayıtlı kimlik bilgileri sistemdeki kimlik bilgilerinin yerini alır.',
    'Hedef hesabın kimlik bilgileriyle başka bir hesaba giriş yapıldığı için bu bilgiler otomatik olarak karantinaya alındı. Hedef hesabı kaldırın veya «Hesap ekle» üzerinden tekrar giriş yapın.',
    'Bu pencerenin hesabı doğrulanamadı. Gerçek zamanlı kota güncellemeleri duraklatıldı.'
  ],
  th: [
    'บัญชีของหน้าต่างนี้',
    'ใช้บัญชีปัจจุบัน',
    'เขียนข้อมูลรับรองที่บันทึกไว้ของบัญชีในหน้าต่างนี้กลับลงในระบบ',
    'ข้อมูลรับรองที่บันทึกไว้ของบัญชีในหน้าต่างนี้จะแทนที่ข้อมูลรับรองของระบบ',
    'ข้อมูลรับรองของบัญชีเป้าหมายเข้าสู่ระบบเป็นอีกบัญชีหนึ่ง จึงถูกกักกันโดยอัตโนมัติ นำบัญชีเป้าหมายออกหรือเข้าสู่ระบบอีกครั้งผ่าน «เพิ่มบัญชี»',
    'ยืนยันบัญชีของหน้าต่างนี้ไม่ได้ จึงหยุดอัปเดตโควตาแบบเรียลไทม์ชั่วคราว'
  ]
};
const accountVerifyPatterns = {
  fr: [
    ['^System credentials belong to (.+)\\. The window account could not be verified\\. Live quota is paused\\.$', 'Les identifiants système appartiennent à $1. Le compte de cette fenêtre n’a pas pu être vérifié. Le suivi du quota en temps réel est suspendu.', ''],
    ['^Reapply the saved credentials for (.+)\\.$', 'Réappliquer les identifiants enregistrés pour $1.', '']
  ],
  ja: [
    ['^System credentials belong to (.+)\\. The window account could not be verified\\. Live quota is paused\\.$', 'システムの認証情報は $1 のものです。このウィンドウのアカウントを確認できませんでした。リアルタイムの利用枠更新を一時停止しています。', ''],
    ['^Reapply the saved credentials for (.+)\\.$', '$1 の保存済みの認証情報を再適用します。', '']
  ],
  ko: [
    ['^System credentials belong to (.+)\\. The window account could not be verified\\. Live quota is paused\\.$', '시스템 자격 증명은 $1 계정의 것입니다. 이 창의 계정을 확인할 수 없습니다. 실시간 할당량 업데이트를 일시 중지했습니다.', ''],
    ['^Reapply the saved credentials for (.+)\\.$', '$1 계정에 저장된 자격 증명을 다시 적용합니다.', '']
  ],
  de: [
    ['^System credentials belong to (.+)\\. The window account could not be verified\\. Live quota is paused\\.$', 'Die Systemanmeldedaten gehören zu $1. Das Konto dieses Fensters konnte nicht bestätigt werden. Die Live-Aktualisierung des Kontingents ist pausiert.', ''],
    ['^Reapply the saved credentials for (.+)\\.$', 'Gespeicherte Anmeldedaten für $1 erneut anwenden.', '']
  ],
  es: [
    ['^System credentials belong to (.+)\\. The window account could not be verified\\. Live quota is paused\\.$', 'Las credenciales del sistema pertenecen a $1. No se pudo verificar la cuenta de esta ventana. Se ha pausado la actualización de la cuota en tiempo real.', ''],
    ['^Reapply the saved credentials for (.+)\\.$', 'Volver a aplicar las credenciales guardadas de $1.', '']
  ],
  ru: [
    ['^System credentials belong to (.+)\\. The window account could not be verified\\. Live quota is paused\\.$', 'Системные учётные данные принадлежат аккаунту $1. Не удалось подтвердить аккаунт этого окна. Обновление квоты в реальном времени приостановлено.', ''],
    ['^Reapply the saved credentials for (.+)\\.$', 'Снова применить сохранённые учётные данные аккаунта $1.', '']
  ],
  vi: [
    ['^System credentials belong to (.+)\\. The window account could not be verified\\. Live quota is paused\\.$', 'Thông tin đăng nhập của hệ thống thuộc về $1. Không thể xác minh tài khoản của cửa sổ này. Đã tạm dừng cập nhật hạn mức theo thời gian thực.', ''],
    ['^Reapply the saved credentials for (.+)\\.$', 'Áp dụng lại thông tin đăng nhập đã lưu cho $1.', '']
  ],
  'pt-BR': [
    ['^System credentials belong to (.+)\\. The window account could not be verified\\. Live quota is paused\\.$', 'As credenciais do sistema pertencem a $1. Não foi possível verificar a conta desta janela. A atualização da cota em tempo real está pausada.', ''],
    ['^Reapply the saved credentials for (.+)\\.$', 'Reaplicar as credenciais salvas de $1.', '']
  ],
  tr: [
    ['^System credentials belong to (.+)\\. The window account could not be verified\\. Live quota is paused\\.$', 'Sistem kimlik bilgileri $1 hesabına ait. Bu pencerenin hesabı doğrulanamadı. Gerçek zamanlı kota güncellemeleri duraklatıldı.', ''],
    ['^Reapply the saved credentials for (.+)\\.$', '$1 hesabının kayıtlı kimlik bilgilerini yeniden uygula.', '']
  ],
  th: [
    ['^System credentials belong to (.+)\\. The window account could not be verified\\. Live quota is paused\\.$', 'ข้อมูลรับรองของระบบเป็นของ $1 ยืนยันบัญชีของหน้าต่างนี้ไม่ได้ จึงหยุดอัปเดตโควตาแบบเรียลไทม์ชั่วคราว', ''],
    ['^Reapply the saved credentials for (.+)\\.$', 'ใช้ข้อมูลรับรองที่บันทึกไว้ของ $1 อีกครั้ง', '']
  ]
};
const bundledRulesTranslations = {
  fr: ['Règles de conversation intégrées', 'Gérez les règles intégrées de Powertools. Redémarrez Antigravity et ouvrez une nouvelle conversation pour appliquer les modifications.'],
  ja: ['組み込みの会話ルール', 'Powertools の組み込みルールを切り替えます。変更を適用するには Antigravity を再起動し、新しい会話を開いてください。'],
  ko: ['기본 제공 대화 규칙', 'Powertools에서 기본 제공하는 규칙을 켜거나 끕니다. 변경 사항을 적용하려면 Antigravity를 다시 시작하고 새 대화를 여세요.'],
  de: ['Integrierte Gesprächsregeln', 'Steuere die integrierten Regeln von Powertools. Starte Antigravity neu und öffne ein neues Gespräch, um Änderungen anzuwenden.'],
  es: ['Reglas de conversación incluidas', 'Controla las reglas incluidas en Powertools. Reinicia Antigravity y abre una conversación nueva para aplicar los cambios.'],
  ru: ['Встроенные правила бесед', 'Управляйте встроенными правилами Powertools. Чтобы применить изменения, перезапустите Antigravity и откройте новую беседу.'],
  vi: ['Quy tắc hội thoại tích hợp', 'Bật hoặc tắt các quy tắc tích hợp của Powertools. Khởi động lại Antigravity và mở cuộc trò chuyện mới để áp dụng thay đổi.'],
  'pt-BR': ['Regras de conversa integradas', 'Ative ou desative as regras integradas do Powertools. Reinicie o Antigravity e abra uma nova conversa para aplicar as alterações.'],
  tr: ['Yerleşik sohbet kuralları', 'Powertools ile gelen kuralları açın veya kapatın. Değişiklikleri uygulamak için Antigravity’yi yeniden başlatın ve yeni bir sohbet açın.'],
  th: ['กฎการสนทนาในตัว', 'เปิดหรือปิดกฎในตัวของ Powertools เริ่ม Antigravity ใหม่และเปิดการสนทนาใหม่เพื่อใช้การเปลี่ยนแปลง']
};

const externalWorkerMessages = [
  'Full access',
  'An explicit request can let local Codex run without a sandbox, access host files and the network, and execute host commands.',
  'Unattributed'
];
const externalWorkerTranslations = {
  fr: ['Accès complet', 'Une demande explicite permet à Codex en local de fonctionner sans bac à sable, d’accéder aux fichiers de l’hôte et au réseau et d’exécuter des commandes sur l’hôte.', 'Sans attribution'],
  ja: ['フルアクセス', '明示的に要求すると、ローカルの Codex はサンドボックスなしで動作し、ホストのファイルやネットワークへのアクセスとホスト上でのコマンド実行が可能になります。', '会話未割り当て'],
  ko: ['전체 액세스', '명시적으로 요청하면 로컬 Codex가 샌드박스 없이 실행되어 호스트 파일과 네트워크에 액세스하고 호스트에서 명령을 실행할 수 있습니다.', '미할당'],
  de: ['Vollzugriff', 'Auf ausdrückliche Anfrage kann der lokale Codex ohne Sandbox laufen, auf Dateien des Hosts und das Netzwerk zugreifen und Befehle auf dem Host ausführen.', 'Nicht zugeordnet'],
  es: ['Acceso completo', 'Una solicitud explícita permite que Codex local se ejecute sin aislamiento, acceda a los archivos del equipo y a la red, y ejecute comandos en el equipo.', 'Sin atribuir'],
  ru: ['Полный доступ', 'При явном запросе локальный Codex может работать без песочницы, получать доступ к файлам хоста и сети, а также выполнять команды на хосте.', 'Без привязки'],
  vi: ['Toàn quyền truy cập', 'Khi có yêu cầu rõ ràng, Codex cục bộ có thể chạy ngoài môi trường cách ly, truy cập tệp trên máy và mạng, đồng thời thực thi lệnh trên máy.', 'Chưa gán'],
  'pt-BR': ['Acesso total', 'Uma solicitação explícita permite que o Codex local rode sem isolamento, acesse os arquivos da máquina e a rede e execute comandos na máquina.', 'Sem atribuição'],
  tr: ['Tam erişim', 'Açık bir istek, yerel Codex’in korumalı alan olmadan çalışmasına, ana makinenin dosyalarına ve ağa erişmesine ve ana makinede komut çalıştırmasına izin verir.', 'Atanmamış'],
  th: ['เข้าถึงทั้งหมด', 'เมื่อมีคำขออย่างชัดเจน Codex ในเครื่องสามารถทำงานโดยไม่มีแซนด์บ็อกซ์ เข้าถึงไฟล์ในเครื่องและเครือข่าย และเรียกใช้คำสั่งบนเครื่องได้', 'ไม่ได้ระบุที่มา']
};

const externalPermissionTranslations = {
  fr: ['Dépasse la limite d’autorisation définie dans les paramètres', 'Autorisation de l’espace de travail non valide'],
  ja: ['設定で指定した権限の上限を超えています', 'ワークスペースの権限が無効です'],
  ko: ['설정의 권한 한도를 초과함', '잘못된 워크스페이스 권한'],
  de: ['Überschreitet die Berechtigungsgrenze in den Einstellungen', 'Ungültige Arbeitsbereichsberechtigung'],
  es: ['Supera el límite de permisos de la configuración', 'Permiso del espacio de trabajo no válido'],
  ru: ['Превышает предел прав в настройках', 'Недопустимые права для рабочей области'],
  vi: ['Vượt giới hạn quyền trong cài đặt', 'Quyền không gian làm việc không hợp lệ'],
  'pt-BR': ['Excede o limite de permissões nas configurações', 'Permissão do workspace inválida'],
  tr: ['Ayarlardaki izin sınırını aşıyor', 'Geçersiz çalışma alanı izni'],
  th: ['เกินขีดจำกัดสิทธิ์ในการตั้งค่า', 'สิทธิ์ในเวิร์กสเปซไม่ถูกต้อง']
};

const codexQuotaTranslations = {
  fr: ['Afficher le quota Codex local', 'Afficher dans l’aperçu le quota restant sur 5 heures et sur une semaine pour Codex en local.'],
  ja: ['ローカルの Codex 使用枠を表示', 'ローカルの Codex の 5 時間枠と週間枠の残量を概要に表示します。'],
  ko: ['로컬 Codex 할당량 표시', '개요에 로컬 Codex의 5시간 및 주간 잔여 할당량을 표시합니다.'],
  de: ['Lokales Codex-Kontingent anzeigen', 'Zeigt in der Übersicht das verbleibende 5-Stunden- und Wochenkontingent für lokales Codex an.'],
  es: ['Mostrar la cuota de Codex local', 'Muestra en el resumen la cuota restante de 5 horas y semanal de Codex local.'],
  ru: ['Показывать квоту локального Codex', 'Показывает в обзоре остаток квоты локального Codex за 5 часов и за неделю.'],
  vi: ['Hiện hạn mức Codex cục bộ', 'Hiện hạn mức 5 giờ và hạn mức tuần còn lại của Codex cục bộ trong phần tổng quan.'],
  'pt-BR': ['Mostrar a cota local do Codex', 'Mostra na visão geral as cotas restantes de 5 horas e da semana para o Codex local.'],
  tr: ['Yerel Codex kotasını göster', 'Genel görünümde yerel Codex’in kalan 5 saatlik ve haftalık kotasını gösterir.'],
  th: ['แสดงโควตา Codex ในเครื่อง', 'แสดงโควตารอบ 5 ชั่วโมงและรายสัปดาห์ที่เหลือของ Codex ในเครื่องในหน้าภาพรวม']
};

const linkMenuMessages = [
  "Open In",
  "Built-in Browser (Default)",
  "External Browser (Default)",
  "Side Panel",
  "Side Panel (Default)",
  "New Tab (Default)",
  "Link Settings"
];

const linkMenuTranslations = {
  "fr": [
    "Ouvrir dans",
    "Navigateur intégré (par défaut)",
    "Navigateur externe (par défaut)",
    "Panneau latéral",
    "Panneau latéral (par défaut)",
    "Nouvel onglet (par défaut)",
    "Paramètres des liens"
  ],
  "ja": [
    "開く場所",
    "内蔵ブラウザ（既定）",
    "外部ブラウザ（既定）",
    "サイドパネル",
    "サイドパネル（既定）",
    "新しいタブ（既定）",
    "リンク設定"
  ],
  "ko": [
    "열기 위치",
    "내장 브라우저(기본값)",
    "외부 브라우저(기본값)",
    "사이드 패널",
    "사이드 패널(기본값)",
    "새 탭(기본값)",
    "링크 설정"
  ],
  "de": [
    "Öffnen in",
    "Integrierter Browser (Standard)",
    "Externer Browser (Standard)",
    "Seitenleiste",
    "Seitenleiste (Standard)",
    "Neuer Tab (Standard)",
    "Link-Einstellungen"
  ],
  "es": [
    "Abrir en",
    "Navegador integrado (predeterminado)",
    "Navegador externo (predeterminado)",
    "Panel lateral",
    "Panel lateral (predeterminado)",
    "Nueva pestaña (predeterminada)",
    "Configuración de enlaces"
  ],
  "ru": [
    "Открыть в",
    "Встроенный браузер (по умолчанию)",
    "Внешний браузер (по умолчанию)",
    "Боковая панель",
    "Боковая панель (по умолчанию)",
    "Новая вкладка (по умолчанию)",
    "Настройки ссылок"
  ],
  "vi": [
    "Mở bằng",
    "Trình duyệt tích hợp (mặc định)",
    "Trình duyệt ngoài (mặc định)",
    "Bảng bên",
    "Bảng bên (mặc định)",
    "Thẻ mới (mặc định)",
    "Cài đặt liên kết"
  ],
  "pt-BR": [
    "Abrir em",
    "Navegador integrado (padrão)",
    "Navegador externo (padrão)",
    "Painel lateral",
    "Painel lateral (padrão)",
    "Nova guia (padrão)",
    "Configurações de links"
  ],
  "tr": [
    "Şurada aç",
    "Yerleşik Tarayıcı (Varsayılan)",
    "Harici Tarayıcı (Varsayılan)",
    "Yan panel",
    "Yan panel (Varsayılan)",
    "Yeni sekme (Varsayılan)",
    "Bağlantı ayarları"
  ],
  "th": [
    "เปิดใน",
    "เบราว์เซอร์ในตัว (ค่าเริ่มต้น)",
    "เบราว์เซอร์ภายนอก (ค่าเริ่มต้น)",
    "แผงด้านข้าง",
    "แผงด้านข้าง (ค่าเริ่มต้น)",
    "แท็บใหม่ (ค่าเริ่มต้น)",
    "การตั้งค่าลิงก์"
  ]
};

const monitorMessages = [
  "Keep read chats in top group",
  "Keep viewed chats in the monitor group until you dismiss them or clear all read chats.",
  "Clear read",
  "Dismiss read chat",
  "Read"
];

const monitorTranslations = {
  "fr": [
    "Conserver les discussions lues dans le groupe supérieur",
    "Les discussions consultées restent dans le groupe de suivi jusqu’à leur retrait individuel ou collectif.",
    "Effacer les discussions lues",
    "Retirer la discussion lue",
    "Lu"
  ],
  "ja": [
    "既読の会話を上部グループに残す",
    "閲覧済みの会話は、個別に削除するか既読を一括で消去するまで監視グループに残ります。",
    "既読を消去",
    "既読の会話を取り除く",
    "既読"
  ],
  "ko": [
    "읽은 대화를 상단 그룹에 유지",
    "확인한 대화는 개별적으로 숨기거나 읽은 대화를 모두 지울 때까지 모니터링 그룹에 남습니다.",
    "읽은 대화 지우기",
    "읽은 대화 숨기기",
    "읽음"
  ],
  "de": [
    "Gelesene Chats in der oberen Gruppe behalten",
    "Geöffnete Chats bleiben in der Monitorgruppe, bis du sie einzeln entfernst oder alle gelesenen Chats ausblendest.",
    "Gelesene ausblenden",
    "Gelesenen Chat ausblenden",
    "Gelesen"
  ],
  "es": [
    "Conservar chats leídos en el grupo superior",
    "Los chats vistos permanecen en el grupo de seguimiento hasta que los quites uno a uno o borres todos los leídos.",
    "Quitar leídos",
    "Quitar chat leído",
    "Leído"
  ],
  "ru": [
    "Оставлять прочитанные чаты в верхней группе",
    "Просмотренные чаты остаются в группе мониторинга, пока вы не уберёте их по одному или все сразу.",
    "Убрать прочитанные",
    "Убрать прочитанный чат",
    "Прочитано"
  ],
  "vi": [
    "Giữ cuộc trò chuyện đã đọc trong nhóm trên cùng",
    "Các cuộc trò chuyện đã xem vẫn nằm trong nhóm theo dõi cho đến khi bạn bỏ từng mục hoặc dọn tất cả mục đã đọc.",
    "Dọn mục đã đọc",
    "Bỏ cuộc trò chuyện đã đọc",
    "Đã đọc"
  ],
  "pt-BR": [
    "Manter conversas lidas no grupo superior",
    "As conversas visualizadas ficam no grupo de monitoramento até serem removidas individualmente ou todas de uma vez.",
    "Limpar lidas",
    "Remover conversa lida",
    "Lida"
  ],
  "tr": [
    "Okunan sohbetleri üst grupta tut",
    "Görüntülenen sohbetler, tek tek kaldırılana veya tüm okunanlar temizlenene kadar izleme grubunda kalır.",
    "Okunanları temizle",
    "Okunan sohbeti kaldır",
    "Okundu"
  ],
  "th": [
    "เก็บแชทที่อ่านแล้วในกลุ่มด้านบน",
    "แชทที่ดูแล้วจะอยู่ในกลุ่มติดตามจนกว่าจะนำออกทีละรายการหรือล้างรายการที่อ่านแล้วทั้งหมด",
    "ล้างรายการที่อ่านแล้ว",
    "นำแชทที่อ่านแล้วออก",
    "อ่านแล้ว"
  ]
};

const pixelMascotsTranslations = {
  fr: 'Mascottes en pixels',
  ja: 'ドット絵マスコット',
  ko: '픽셀 마스코트',
  de: 'Pixel-Maskottchen',
  es: 'Mascotas de píxeles',
  ru: 'Пиксельные талисманы',
  vi: 'Linh vật pixel',
  'pt-BR': 'Mascotes em pixels',
  tr: 'Piksel maskotları',
  th: 'มาสคอตพิกเซล'
};

const messageEditMessages = [
  'Wait for the current turn to finish before editing this message.',
  'This message cannot be edited right now.',
  'Could not revert to this message. Your edit was kept.',
  'Could not send the edited message. Your edit was kept.'
];
const messageEditTranslations = {
  fr: ['Attendez la fin du tour en cours avant de modifier ce message.', 'Ce message ne peut pas être modifié pour le moment.', 'Impossible de revenir à ce message. Votre modification a été conservée.', 'Impossible d’envoyer le message modifié. Votre modification a été conservée.'],
  ja: ['現在のターンが終わってから、このメッセージを編集してください。', '現在、このメッセージは編集できません。', 'このメッセージまで戻せませんでした。編集内容は保持されています。', '編集したメッセージを送信できませんでした。編集内容は保持されています。'],
  ko: ['현재 턴이 끝난 후 이 메시지를 편집하세요.', '지금은 이 메시지를 편집할 수 없습니다.', '이 메시지로 되돌릴 수 없습니다. 편집 내용은 보존되었습니다.', '편집한 메시지를 보낼 수 없습니다. 편집 내용은 보존되었습니다.'],
  de: ['Warte, bis der aktuelle Zug abgeschlossen ist, bevor du diese Nachricht bearbeitest.', 'Diese Nachricht kann derzeit nicht bearbeitet werden.', 'Die Unterhaltung konnte nicht auf diese Nachricht zurückgesetzt werden. Deine Änderungen wurden beibehalten.', 'Die bearbeitete Nachricht konnte nicht gesendet werden. Deine Änderungen wurden beibehalten.'],
  es: ['Espera a que termine el turno actual antes de editar este mensaje.', 'Este mensaje no se puede editar ahora.', 'No se pudo volver a este mensaje. Tu edición se conservó.', 'No se pudo enviar el mensaje editado. Tu edición se conservó.'],
  ru: ['Дождитесь завершения текущего хода, прежде чем редактировать это сообщение.', 'Сейчас это сообщение нельзя отредактировать.', 'Не удалось вернуться к этому сообщению. Ваши изменения сохранены.', 'Не удалось отправить отредактированное сообщение. Ваши изменения сохранены.'],
  vi: ['Hãy chờ lượt hiện tại kết thúc trước khi sửa tin nhắn này.', 'Hiện chưa thể sửa tin nhắn này.', 'Không thể quay lại tin nhắn này. Nội dung bạn sửa vẫn được giữ lại.', 'Không thể gửi tin nhắn đã sửa. Nội dung bạn sửa vẫn được giữ lại.'],
  'pt-BR': ['Aguarde o fim do turno atual antes de editar esta mensagem.', 'Esta mensagem não pode ser editada no momento.', 'Não foi possível voltar a esta mensagem. Sua edição foi preservada.', 'Não foi possível enviar a mensagem editada. Sua edição foi preservada.'],
  tr: ['Bu mesajı düzenlemeden önce mevcut turun bitmesini bekleyin.', 'Bu mesaj şu anda düzenlenemiyor.', 'Bu mesaja geri dönülemedi. Düzenlemeniz korundu.', 'Düzenlenen mesaj gönderilemedi. Düzenlemeniz korundu.'],
  th: ['รอให้รอบปัจจุบันเสร็จสิ้นก่อนแก้ไขข้อความนี้', 'ไม่สามารถแก้ไขข้อความนี้ได้ในขณะนี้', 'ไม่สามารถย้อนกลับมาที่ข้อความนี้ได้ การแก้ไขของคุณยังคงอยู่', 'ไม่สามารถส่งข้อความที่แก้ไขแล้วได้ การแก้ไขของคุณยังคงอยู่']
};

const recentNativeLangOrder = ['fr', 'ja', 'ko', 'de', 'es', 'ru', 'vi', 'pt-BR', 'tr', 'th'];
const editRecoveryRows = [
  ['See the release page for notes and installation instructions.',
    'Consultez les notes et les instructions d’installation sur la page de la version.',
    '更新内容とインストール手順はリリースページをご覧ください。',
    '릴리스 페이지에서 변경 사항과 설치 방법을 확인하세요.',
    'Änderungen und Installationshinweise findest du auf der Release-Seite.',
    'Consulta las novedades y las instrucciones de instalación en la página de la versión.',
    'Изменения и инструкции по установке доступны на странице выпуска.',
    'Xem nội dung cập nhật và hướng dẫn cài đặt trên trang phát hành.',
    'Veja as notas e as instruções de instalação na página da versão.',
    'Sürüm notları ve kurulum talimatları için sürüm sayfasına bakın.',
    'ดูรายละเอียดการอัปเดตและวิธีติดตั้งในหน้าเผยแพร่เวอร์ชัน'],
  ['Could not read the full edit. Your changes were kept and the conversation was not reverted.', 'Impossible de lire toute la modification. Vos changements ont été conservés et la conversation n’a pas été rétablie à un état antérieur.', '編集内容をすべて読み取れませんでした。変更内容は保持され、会話は巻き戻されていません。', '편집 내용을 모두 읽을 수 없습니다. 변경 사항은 보존되었으며 대화는 이전 상태로 돌아가지 않았습니다.', 'Die Änderung konnte nicht vollständig gelesen werden. Deine Änderungen wurden beibehalten und die Unterhaltung wurde nicht zurückgesetzt.', 'No se pudo leer toda la edición. Se conservaron los cambios y no se revirtió la conversación.', 'Не удалось прочитать все правки. Изменения сохранены, откат разговора не выполнен.', 'Không thể đọc toàn bộ nội dung chỉnh sửa. Các thay đổi được giữ lại và cuộc trò chuyện chưa bị hoàn tác.', 'Não foi possível ler toda a edição. Suas alterações foram mantidas e a conversa não foi revertida.', 'Düzenlemenin tamamı okunamadı. Değişiklikleriniz korundu ve konuşma geri alınmadı.', 'อ่านเนื้อหาที่แก้ไขได้ไม่ครบ ระบบเก็บการแก้ไขไว้และไม่ได้ย้อนกลับการสนทนา'],
  ['Restore unsent edit', 'Restaurer la modification non envoyée', '未送信の編集内容を復元', '보내지 못한 수정 내용 복원', 'Nicht gesendete Änderung wiederherstellen', 'Restaurar edición sin enviar', 'Восстановить неотправленные правки', 'Khôi phục nội dung chỉnh sửa chưa gửi', 'Restaurar edição não enviada', 'Gönderilmemiş düzenlemeyi geri yükle', 'กู้คืนการแก้ไขที่ยังไม่ได้ส่ง'],
  ['Save and clear the current message and attachments before restoring the edit.', 'Enregistrez puis retirez le message actuel et ses pièces jointes avant de restaurer la modification.', '編集内容を復元する前に、現在のメッセージと添付ファイルを保存してから入力欄を空にしてください。', '수정 내용을 복원하기 전에 현재 메시지와 첨부 파일을 저장한 후 입력란을 비우세요.', 'Speichere und entferne die aktuelle Nachricht und ihre Anhänge, bevor du die Änderung wiederherstellst.', 'Guarda y borra el mensaje actual y los archivos adjuntos antes de restaurar la edición.', 'Перед восстановлением правок сохраните текущее сообщение и вложения, затем очистите поле ввода и удалите вложения.', 'Hãy lưu rồi xóa tin nhắn hiện tại và tệp đính kèm trước khi khôi phục nội dung chỉnh sửa.', 'Salve e remova a mensagem atual e os anexos antes de restaurar a edição.', 'Düzenlemeyi geri yüklemeden önce mevcut mesajı ve ekleri kaydedip temizleyin.', 'บันทึกและล้างข้อความปัจจุบันและไฟล์แนบก่อนกู้คืนการแก้ไข'],
];
const recentNativeRows = [
  ['Attachment limit reached. The other files were inserted as references', 'Limite de pièces jointes atteinte. Les autres fichiers ont été insérés comme références', '添付の上限に達したため、残りのファイルは参照として挿入しました', '첨부 한도에 도달하여 나머지 파일은 참조로 삽입했습니다', 'Anhangslimit erreicht. Die übrigen Dateien wurden als Verweise eingefügt', 'Se alcanzó el límite de adjuntos. Los demás archivos se insertaron como referencias', 'Достигнут лимит вложений. Остальные файлы вставлены как ссылки', 'Đã đạt giới hạn tệp đính kèm. Các tệp còn lại được chèn dưới dạng tham chiếu', 'Limite de anexos atingido. Os demais arquivos foram inseridos como referências', 'Ek sınırına ulaşıldı. Diğer dosyalar başvuru olarak eklendi', 'แนบไฟล์ครบจำนวนแล้ว ไฟล์ที่เหลือถูกแทรกเป็นการอ้างอิง'],
  ['This file is outside the current project folder and cannot be previewed', 'Ce fichier se trouve hors du dossier du projet actuel et ne peut pas être prévisualisé', 'このファイルは現在のプロジェクトフォルダーの外にあるため、プレビューできません', '이 파일은 현재 프로젝트 폴더 밖에 있어 미리 볼 수 없습니다', 'Diese Datei liegt außerhalb des aktuellen Projektordners und kann nicht in der Vorschau angezeigt werden', 'Este archivo está fuera de la carpeta del proyecto actual y no se puede previsualizar', 'Этот файл находится вне папки текущего проекта, поэтому предпросмотр недоступен', 'Tệp này nằm ngoài thư mục dự án hiện tại nên không thể xem trước', 'Este arquivo está fora da pasta do projeto atual e não pode ser pré-visualizado', 'Bu dosya geçerli proje klasörünün dışında olduğu için önizlenemiyor', 'ไฟล์นี้อยู่นอกโฟลเดอร์โปรเจกต์ปัจจุบัน จึงแสดงตัวอย่างไม่ได้'],
  ['Pin Entire Project', 'Épingler tout le projet', 'プロジェクト全体をピン留め', '전체 프로젝트 고정', 'Gesamtes Projekt anheften', 'Fijar todo el proyecto', 'Закрепить весь проект', 'Ghim toàn bộ dự án', 'Fixar todo o projeto', 'Tüm Projeyi Sabitle', 'ปักหมุดทั้งโปรเจกต์'],
  ['Pin Entire Workspace', 'Épingler tout l’espace de travail', 'ワークスペース全体をピン留め', '전체 작업 영역 고정', 'Gesamten Arbeitsbereich anheften', 'Fijar todo el espacio de trabajo', 'Закрепить всю рабочую область', 'Ghim toàn bộ workspace', 'Fixar todo o espaço de trabalho', 'Tüm Çalışma Alanını Sabitle', 'ปักหมุดทั้งเวิร์กสเปซ'],
  ['Unpin Project', 'Désépingler le projet', 'プロジェクトのピン留めを解除', '프로젝트 고정 해제', 'Projekt loslösen', 'Desfijar proyecto', 'Открепить проект', 'Bỏ ghim dự án', 'Desafixar projeto', 'Projenin Sabitlemesini Kaldır', 'เลิกปักหมุดโปรเจกต์'],
  ['Unpin Workspace', 'Désépingler l’espace de travail', 'ワークスペースのピン留めを解除', '작업 영역 고정 해제', 'Arbeitsbereich loslösen', 'Desfijar espacio de trabajo', 'Открепить рабочую область', 'Bỏ ghim workspace', 'Desafixar espaço de trabalho', 'Çalışma Alanı Sabitlemesini Kaldır', 'เลิกปักหมุดเวิร์กสเปซ'],
  ['Move to Project', 'Déplacer vers le projet', 'プロジェクトへ移動', '프로젝트로 이동', 'In Projekt verschieben', 'Mover a proyecto', 'Переместить в проект', 'Chuyển đến dự án', 'Mover para o projeto', 'Projeye Taşı', 'ย้ายไปยังโปรเจกต์'],
  ['Move to Workspace', 'Déplacer vers l’espace de travail', 'ワークスペースへ移動', '작업 영역으로 이동', 'In Arbeitsbereich verschieben', 'Mover a espacio de trabajo', 'Переместить в рабочую область', 'Chuyển đến workspace', 'Mover para o espaço de trabalho', 'Çalışma Alanına Taşı', 'ย้ายไปยังเวิร์กสเปซ'],
  ['Remove from Project', 'Retirer du projet', 'プロジェクトから削除', '프로젝트에서 제거', 'Aus Projekt entfernen', 'Quitar del proyecto', 'Убрать из проекта', 'Xóa khỏi dự án', 'Remover do projeto', 'Projeden Kaldır', 'นำออกจากโปรเจกต์'],
  ['Remove from Workspace', 'Retirer de l’espace de travail', 'ワークスペースから削除', '작업 영역에서 제거', 'Aus Arbeitsbereich entfernen', 'Quitar del espacio de trabajo', 'Убрать из рабочей области', 'Xóa khỏi workspace', 'Remover do espaço de trabalho', 'Çalışma Alanından Kaldır', 'นำออกจากเวิร์กสเปซ'],
  ['New Project...', 'Nouveau projet…', '新しいプロジェクト…', '새 프로젝트…', 'Neues Projekt…', 'Nuevo proyecto…', 'Новый проект…', 'Dự án mới…', 'Novo projeto…', 'Yeni Proje…', 'โปรเจกต์ใหม่…'],
  ['New Workspace...', 'Nouvel espace de travail…', '新しいワークスペース…', '새 작업 영역…', 'Neuer Arbeitsbereich…', 'Nuevo espacio de trabajo…', 'Новая рабочая область…', 'Workspace mới…', 'Novo espaço de trabalho…', 'Yeni Çalışma Alanı…', 'เวิร์กสเปซใหม่…'],
  ['Archive Project', 'Archiver le projet', 'プロジェクトをアーカイブ', '프로젝트 보관', 'Projekt archivieren', 'Archivar proyecto', 'Архивировать проект', 'Lưu trữ dự án', 'Arquivar projeto', 'Projeyi Arşivle', 'เก็บถาวรโปรเจกต์'],
  ['Archive Workspace', 'Archiver l’espace de travail', 'ワークスペースをアーカイブ', '작업 영역 보관', 'Arbeitsbereich archivieren', 'Archivar espacio de trabajo', 'Архивировать рабочую область', 'Lưu trữ workspace', 'Arquivar espaço de trabalho', 'Çalışma Alanını Arşivle', 'เก็บถาวรเวิร์กสเปซ'],
  ['Copy Workspace Name', 'Copier le nom de l’espace de travail', 'ワークスペース名をコピー', '작업 영역 이름 복사', 'Arbeitsbereichsnamen kopieren', 'Copiar nombre del espacio de trabajo', 'Копировать название рабочей области', 'Sao chép tên workspace', 'Copiar nome do espaço de trabalho', 'Çalışma Alanı Adını Kopyala', 'คัดลอกชื่อเวิร์กสเปซ'],
  ['Delete Workspace', 'Supprimer l’espace de travail', 'ワークスペースを削除', '작업 영역 삭제', 'Arbeitsbereich löschen', 'Eliminar espacio de trabajo', 'Удалить рабочую область', 'Xóa workspace', 'Excluir espaço de trabalho', 'Çalışma Alanını Sil', 'ลบเวิร์กสเปซ'],
  ['Delete workspace', 'Supprimer l’espace de travail', 'ワークスペースを削除', '작업 영역 삭제', 'Arbeitsbereich löschen', 'Eliminar espacio de trabajo', 'Удалить рабочую область', 'Xóa workspace', 'Excluir espaço de trabalho', 'Çalışma alanını sil', 'ลบเวิร์กสเปซ'],
  ['Outside of Project', 'Hors projet', 'プロジェクト外', '프로젝트 외부', 'Außerhalb eines Projekts', 'Fuera de proyecto', 'Вне проекта', 'Ngoài dự án', 'Fora do projeto', 'Proje Dışında', 'นอกโปรเจกต์'],
  ['Standalone', 'Autonome', '単独', '독립 대화', 'Eigenständig', 'Independiente', 'Отдельные', 'Độc lập', 'Avulsa', 'Bağımsız', 'เดี่ยว'],
  ['New Group', 'Nouveau groupe', '新しいグループ', '새 그룹', 'Neue Gruppe', 'Nuevo grupo', 'Новая группа', 'Nhóm mới', 'Novo grupo', 'Yeni Grup', 'กลุ่มใหม่'],
  ['Move to Group', 'Déplacer vers le groupe', 'グループへ移動', '그룹으로 이동', 'In Gruppe verschieben', 'Mover a grupo', 'Переместить в группу', 'Chuyển đến nhóm', 'Mover para o grupo', 'Gruba Taşı', 'ย้ายไปยังกลุ่ม'],
  ['Rename Group', 'Renommer le groupe', 'グループ名を変更', '그룹 이름 변경', 'Gruppe umbenennen', 'Renombrar grupo', 'Переименовать группу', 'Đổi tên nhóm', 'Renomear grupo', 'Grubu Yeniden Adlandır', 'เปลี่ยนชื่อกลุ่ม'],
  ['Delete Group', 'Supprimer le groupe', 'グループを削除', '그룹 삭제', 'Gruppe löschen', 'Eliminar grupo', 'Удалить группу', 'Xóa nhóm', 'Excluir grupo', 'Grubu Sil', 'ลบกลุ่ม'],
  ['Group name', 'Nom du groupe', 'グループ名', '그룹 이름', 'Gruppenname', 'Nombre del grupo', 'Название группы', 'Tên nhóm', 'Nome do grupo', 'Grup adı', 'ชื่อกลุ่ม'],
  ['A group with this name already exists.', 'Un groupe portant ce nom existe déjà.', 'この名前のグループはすでに存在します。', '이 이름의 그룹이 이미 있습니다.', 'Eine Gruppe mit diesem Namen existiert bereits.', 'Ya existe un grupo con este nombre.', 'Группа с таким названием уже существует.', 'Đã tồn tại nhóm với tên này.', 'Já existe um grupo com este nome.', 'Bu adda bir grup zaten var.', 'มีกลุ่มชื่อนี้อยู่แล้ว'],
  ['Remove from Split', 'Retirer de la vue fractionnée', '分割表示から外す', '분할 보기에서 제거', 'Aus geteilter Ansicht entfernen', 'Quitar de la vista dividida', 'Убрать из разделённого вида', 'Bỏ khỏi chế độ chia đôi', 'Remover da divisão', 'Bölünmüş Görünümden Kaldır', 'นำออกจากการแบ่งหน้าจอ'],
  ['Archive Conversation', 'Archiver la conversation', '会話をアーカイブ', '대화 보관', 'Unterhaltung archivieren', 'Archivar conversación', 'Архивировать диалог', 'Lưu trữ cuộc trò chuyện', 'Arquivar conversa', 'Sohbeti Arşivle', 'เก็บถาวรบทสนทนา'],
  ['Restore Conversation', 'Restaurer la conversation', '会話を復元', '대화 복원', 'Unterhaltung wiederherstellen', 'Restaurar conversación', 'Восстановить диалог', 'Khôi phục hội thoại', 'Restaurar conversa', 'Sohbeti Geri Yükle', 'กู้คืนบทสนทนา'],
  ['View Debug', 'Afficher le débogage', 'デバッグを表示', '디버그 보기', 'Debug anzeigen', 'Ver depuración', 'Показать отладку', 'Xem gỡ lỗi', 'Ver depuração', 'Hata Ayıklamayı Göster', 'ดูข้อมูลดีบัก'],
  ['Telemetry is disabled in Settings', 'La télémétrie est désactivée dans les paramètres', '設定でテレメトリが無効になっています', '설정에서 텔레메트리가 비활성화되어 있습니다', 'Telemetrie ist in den Einstellungen deaktiviert', 'La telemetría está desactivada en Configuración', 'Телеметрия отключена в настройках', 'Dữ liệu đo từ xa đã bị tắt trong Cài đặt', 'A telemetria está desativada nas Configurações', 'Telemetri Ayarlarda devre dışı bırakıldı', 'ปิดใช้งาน Telemetry ไว้ในการตั้งค่า'],
  ['Hide from Sidebar', 'Masquer de la barre latérale', 'サイドバーから隠す', '사이드바에서 숨기기', 'Aus Seitenleiste ausblenden', 'Ocultar de la barra lateral', 'Скрыть из боковой панели', 'Ẩn khỏi thanh bên', 'Ocultar da barra lateral', 'Kenar Çubuğundan Gizle', 'ซ่อนจากแถบด้านข้าง'],
  ['Hide', 'Masquer', '非表示', '숨기기', 'Ausblenden', 'Ocultar', 'Скрыть', 'Ẩn', 'Ocultar', 'Gizle', 'ซ่อน'],
  ['Move Up', 'Monter', '上へ移動', '위로 이동', 'Nach oben', 'Subir', 'Переместить вверх', 'Di chuyển lên', 'Mover para cima', 'Yukarı Taşı', 'เลื่อนขึ้น'],
  ['Move Down', 'Descendre', '下へ移動', '아래로 이동', 'Nach unten', 'Bajar', 'Переместить вниз', 'Di chuyển xuống', 'Mover para baixo', 'Aşağı Taşı', 'เลื่อนลง'],
  ['Resolve', 'Marquer comme résolu', '完了にする', '처리 완료', 'Erledigen', 'Resolver', 'Отметить решённым', 'Đánh dấu đã xử lý', 'Resolver', 'Çözüldü Olarak İşaretle', 'ทำเครื่องหมายว่าเสร็จแล้ว'],
  ['Inbox Mode', 'Mode boîte de réception', '受信トレイモード', '받은 편지함 모드', 'Posteingangsmodus', 'Modo bandeja de entrada', 'Режим входящих', 'Chế độ hộp thư đến', 'Modo Caixa de entrada', 'Gelen Kutusu Modu', 'โหมดกล่องขาเข้า'],
  ['Working Section', 'Section En cours', '処理中セクション', '작업 중 섹션', 'Bereich „In Arbeit“', 'Sección En curso', 'Раздел «В работе»', 'Mục Đang xử lý', 'Seção Em andamento', 'Çalışanlar Bölümü', 'ส่วนกำลังทำงาน'],
  ['Inbox', 'Boîte de réception', '受信トレイ', '받은 편지함', 'Posteingang', 'Bandeja de entrada', 'Входящие', 'Hộp thư đến', 'Caixa de entrada', 'Gelen Kutusu', 'กล่องขาเข้า'],
  ['Resolved', 'Résolues', '完了済み', '처리 완료', 'Erledigt', 'Resueltas', 'Решённые', 'Đã xử lý', 'Resolvidas', 'Çözüldü', 'จัดการแล้ว'],
  ['All caught up', 'Tout est à jour', 'すべて処理済み', '모두 확인했습니다', 'Alles erledigt', 'Todo al día', 'Всё обработано', 'Đã xử lý hết', 'Tudo em dia', 'Hepsi tamamlandı', 'จัดการครบหมดแล้ว'],
  ['Keep running conversations in a separate Working section instead of in the Inbox.', 'Conserve les conversations en cours dans une section distincte au lieu de la boîte de réception.', '実行中の会話を受信トレイではなく別の処理中セクションに表示します。', '실행 중인 대화를 받은 편지함 대신 별도의 작업 중 섹션에 표시합니다.', 'Laufende Unterhaltungen in einem eigenen Bereich statt im Posteingang anzeigen.', 'Mantiene las conversaciones activas en una sección separada en lugar de la bandeja de entrada.', 'Держать выполняющиеся диалоги в отдельном разделе «В работе» вместо «Входящих».', 'Giữ các cuộc trò chuyện đang chạy ở mục Đang xử lý riêng thay vì trong Hộp thư đến.', 'Mantém conversas em execução em uma seção separada em vez da Caixa de entrada.', 'Çalışan sohbetleri Gelen Kutusu yerine ayrı bir Çalışanlar bölümünde tutar.', 'แยกบทสนทนาที่กำลังทำงานไว้ในส่วนกำลังทำงานแทนที่จะอยู่ในกล่องขาเข้า'],
  ['Auto-Resolve', 'Résolution automatique', '自動完了', '자동 처리 완료', 'Automatisch erledigen', 'Resolución automática', 'Автозавершение', 'Tự động hoàn tất', 'Resolução automática', 'Otomatik Çözümle', 'จัดการอัตโนมัติ'],
  ['Move idle Inbox conversations to Resolved automatically after the selected time.', 'Déplace automatiquement les conversations inactives de la boîte de réception vers Résolues après le délai choisi.', '指定時間操作がない受信トレイの会話を自動的に完了済みへ移動します。', '선택한 시간이 지나면 유휴 상태인 받은 편지함 대화를 자동으로 처리 완료로 이동합니다.', 'Verschiebt inaktive Posteingangs-Unterhaltungen nach der gewählten Zeit automatisch zu Erledigt.', 'Mueve automáticamente a Resueltas las conversaciones inactivas de la bandeja de entrada tras el tiempo elegido.', 'Автоматически переносить неактивные диалоги из «Входящих» в «Решённые» по истечении выбранного времени.', 'Tự động chuyển hội thoại không hoạt động từ Hộp thư đến sang Đã xử lý sau thời gian đã chọn.', 'Move automaticamente conversas ociosas da Caixa de entrada para Resolvidas após o tempo selecionado.', 'Seçilen süreden sonra boşta kalan Gelen Kutusu sohbetlerini otomatik olarak Çözüldü bölümüne taşır.', 'ย้ายบทสนทนาในกล่องขาเข้าที่ไม่มีความเคลื่อนไหวไปยังจัดการแล้วโดยอัตโนมัติหลังครบเวลาที่เลือก'],
  ['Last Activity', 'Dernière activité', '最終アクティビティ', '최근 활동', 'Letzte Aktivität', 'Última actividad', 'Последняя активность', 'Hoạt động gần nhất', 'Última atividade', 'Son Etkinlik', 'กิจกรรมล่าสุด'],
  ['Any time', 'N’importe quand', 'すべての期間', '전체 기간', 'Jederzeit', 'En cualquier momento', 'За всё время', 'Bất kỳ lúc nào', 'Qualquer período', 'Herhangi bir zaman', 'ทุกช่วงเวลา'],
  ['3 days', '3 jours', '3日間', '3일', '3 Tage', '3 días', '3 дня', '3 ngày', '3 dias', '3 gün', '3 วัน'],
  ['7 days', '7 jours', '7日間', '7일', '7 Tage', '7 días', '7 дней', '7 ngày', '7 dias', '7 gün', '7 วัน'],
  ['14 days', '14 jours', '14日間', '14일', '14 Tage', '14 días', '14 дней', '14 ngày', '14 dias', '14 gün', '14 วัน'],
  ['21 days', '21 jours', '21日間', '21일', '21 Tage', '21 días', '21 день', '21 ngày', '21 dias', '21 gün', '21 วัน'],
  ['Manual Order', 'Ordre manuel', '手動並び替え', '수동 순서', 'Manuelle Reihenfolge', 'Orden manual', 'Ручной порядок', 'Thứ tự thủ công', 'Ordem manual', 'Manuel Sıralama', 'จัดเรียงด้วยตนเอง'],
  ['Locked while grouped by Status', 'Verrouillé lors du regroupement par statut', 'ステータス別グループ化中は固定', '상태별 그룹화 중에는 고정됨', 'Bei Gruppierung nach Status gesperrt', 'Bloqueado al agrupar por estado', 'Заблокировано при группировке по статусу', 'Đã khóa khi nhóm theo trạng thái', 'Bloqueado ao agrupar por status', 'Duruma göre gruplandırıldığında kilitli', 'ล็อกไว้ขณะจัดกลุ่มตามสถานะ'],
  ['Sort Workspaces', 'Trier les espaces de travail', 'ワークスペースの並び替え', '작업 영역 정렬', 'Arbeitsbereiche sortieren', 'Ordenar espacios de trabajo', 'Сортировка рабочих областей', 'Sắp xếp workspace', 'Ordenar espaços de trabalho', 'Çalışma Alanlarını Sırala', 'จัดเรียงเวิร์กสเปซ'],
  ['File', 'Fichier', 'ファイル', '파일', 'Datei', 'Archivo', 'Файл', 'Tệp', 'Arquivo', 'Dosya', 'ไฟล์'],
  ['Show Automations', 'Afficher les automatisations', 'オートメーションを表示', '자동화 표시', 'Automatisierungen anzeigen', 'Mostrar automatizaciones', 'Показывать автоматизации', 'Hiển thị tự động hóa', 'Mostrar automações', 'Otomasyonları Göster', 'แสดงระบบอัตโนมัติ'],
  ['Show Plugins', 'Afficher les plugins', 'プラグインを表示', '플러그인 표시', 'Plugins anzeigen', 'Mostrar plugins', 'Показывать плагины', 'Hiển thị plugin', 'Mostrar plugins', 'Eklentileri Göster', 'แสดงปลั๊กอิน'],
  ['Subtitle', 'Sous-titre', 'サブタイトル', '부제목', 'Untertitel', 'Subtítulo', 'Подзаголовок', 'Phụ đề', 'Subtítulo', 'Alt Başlık', 'คำบรรยาย'],
  ['Project + Worktree', 'Projet + Worktree', 'プロジェクト + ワークツリー', '프로젝트 + 워크트리', 'Projekt + Worktree', 'Proyecto + Árbol de trabajo', 'Проект + Worktree', 'Dự án + Worktree', 'Projeto + Worktree', 'Proje + Çalışma Ağacı', 'โปรเจกต์ + Worktree'],
  ['Workspace + Worktree', 'Espace de travail + Worktree', 'ワークスペース + ワークツリー', '작업 영역 + 워크트리', 'Arbeitsbereich + Worktree', 'Espacio de trabajo + Árbol de trabajo', 'Рабочая область + Worktree', 'Workspace + Worktree', 'Espaço de trabalho + Worktree', 'Çalışma Alanı + Çalışma Ağacı', 'เวิร์กสเปซ + Worktree'],
  ['Repo', 'Dépôt', 'リポジトリ', '저장소', 'Repository', 'Repositorio', 'Репозиторий', 'Kho lưu trữ', 'Repositório', 'Depo', 'รีโพ'],
  ['Automatically pin conversations when you send a message. Unpin as needed to keep your Pinned list focused.', 'Épingle automatiquement les conversations lorsque vous envoyez un message. Désépinglez au besoin pour garder la liste concise.', 'メッセージを送信すると会話を自動的にピン留めします。必要に応じて解除して整理できます。', '메시지를 보내면 대화를 자동으로 고정합니다. 필요할 때 고정을 해제해 목록을 간결하게 유지하세요.', 'Heftet Unterhaltungen beim Senden einer Nachricht automatisch an. Bei Bedarf loslösen, um die Liste übersichtlich zu halten.', 'Fija automáticamente las conversaciones al enviar un mensaje. Desfija cuando necesites mantener la lista ordenada.', 'Автоматически закреплять диалоги при отправке сообщения. Открепляйте лишние, чтобы список оставался компактным.', 'Tự động ghim cuộc trò chuyện khi bạn gửi tin nhắn. Bỏ ghim khi cần để giữ danh sách gọn gàng.', 'Fixa conversas automaticamente ao enviar uma mensagem. Desafixe quando precisar manter a lista enxuta.', 'Mesaj gönderdiğinizde sohbetleri otomatik sabitler. Listeyi düzenli tutmak için gerektiğinde sabitlemeyi kaldırın.', 'ปักหมุดบทสนทนาอัตโนมัติเมื่อคุณส่งข้อความ เลิกปักหมุดได้ตามต้องการเพื่อให้รายการกระชับ'],
  ['Only Unread', 'Non lues uniquement', '未読のみ', '읽지 않은 항목만', 'Nur ungelesene', 'Solo no leídas', 'Только непрочитанные', 'Chỉ chưa đọc', 'Somente não lidas', 'Yalnızca Okunmayanlar', 'ยังไม่ได้อ่านเท่านั้น'],
  ['Only Archived', 'Archivées uniquement', 'アーカイブ済みのみ', '보관된 항목만', 'Nur archivierte', 'Solo archivadas', 'Только архивные', 'Chỉ đã lưu trữ', 'Somente arquivadas', 'Yalnızca Arşivlenenler', 'ที่เก็บถาวรเท่านั้น'],
  ['Unread', 'Non lu', '未読', '읽지 않음', 'Ungelesen', 'Sin leer', 'Непрочитано', 'Chưa đọc', 'Não lido', 'Okunmadı', 'ยังไม่ได้อ่าน'],
  ['Ready to review', 'Prêt à vérifier', '確認の準備ができました', '검토 준비 완료', 'Bereit zur Prüfung', 'Listo para revisar', 'Готово к проверке', 'Sẵn sàng xem lại', 'Pronto para revisar', 'İncelemeye hazır', 'พร้อมให้ตรวจสอบ'],
  ['Canceling', 'Annulation', 'キャンセル中', '취소 중', 'Wird abgebrochen', 'Cancelando', 'Отмена', 'Đang hủy', 'Cancelando', 'İptal ediliyor', 'กำลังยกเลิก'],
  ['Recent Conversations', 'Conversations récentes', '最近の会話', '최근 대화', 'Letzte Unterhaltungen', 'Conversaciones recientes', 'Недавние диалоги', 'Cuộc trò chuyện gần đây', 'Conversas recentes', 'Son Sohbetler', 'บทสนทนาล่าสุด'],
  ['No matching conversations', 'Aucune conversation correspondante', '一致する会話がありません', '일치하는 대화가 없습니다', 'Keine passenden Unterhaltungen', 'No hay conversaciones coincidentes', 'Подходящих диалогов не найдено', 'Không có cuộc trò chuyện phù hợp', 'Nenhuma conversa correspondente', 'Eşleşen sohbet yok', 'ไม่พบบทสนทนาที่ตรงกัน'],
  ['No archived conversations', 'Aucune conversation archivée', 'アーカイブされた会話はありません', '보관된 대화가 없습니다', 'Keine archivierten Unterhaltungen', 'No hay conversaciones archivadas', 'Нет архивных диалогов', 'Không có cuộc trò chuyện đã lưu trữ', 'Nenhuma conversa arquivada', 'Arşivlenmiş sohbet yok', 'ไม่มีบทสนทนาที่เก็บถาวร'],
  ['Loading conversations...', 'Chargement des conversations…', '会話を読み込み中…', '대화 불러오는 중…', 'Unterhaltungen werden geladen…', 'Cargando conversaciones…', 'Загрузка диалогов…', 'Đang tải cuộc trò chuyện…', 'Carregando conversas…', 'Sohbetler yükleniyor…', 'กำลังโหลดบทสนทนา…'],
  ['In Progress', 'En cours', '進行中', '진행 중', 'In Bearbeitung', 'En curso', 'Выполняется', 'Đang tiến hành', 'Em andamento', 'Devam Ediyor', 'กำลังดำเนินการ'],
  ['Needs Input', 'Saisie requise', '入力待ち', '입력 필요', 'Eingabe erforderlich', 'Requiere entrada', 'Требуется ввод', 'Cần nhập liệu', 'Precisa de entrada', 'Giriş Gerekli', 'ต้องการข้อมูลเพิ่มเติม'],
  ['Needs Attention', 'Attention requise', '要確認', '확인 필요', 'Aufmerksamkeit erforderlich', 'Requiere atención', 'Требует внимания', 'Cần chú ý', 'Requer atenção', 'Dikkat Gerektiriyor', 'ต้องตรวจสอบ'],
  ['Needs attention', 'Attention requise', '要確認', '확인 필요', 'Aufmerksamkeit erforderlich', 'Requiere atención', 'Требует внимания', 'Cần chú ý', 'Requer atenção', 'Dikkat gerektiriyor', 'ต้องตรวจสอบ'],
  ['Stalled', 'Bloqué', '停止中', '정체됨', 'Stockend', 'Detenido', 'Завис', 'Bị chững', 'Parado', 'Durakladı', 'หยุดชะงัก'],
  ['Unsent draft', 'Brouillon non envoyé', '未送信の下書き', '미전송 초안', 'Nicht gesendeter Entwurf', 'Borrador sin enviar', 'Неотправленный черновик', 'Bản nháp chưa gửi', 'Rascunho não enviado', 'Gönderilmemiş taslak', 'ฉบับร่างที่ยังไม่ส่ง'],
  ['This chat is archived.', 'Cette discussion est archivée.', 'このチャットはアーカイブ済みです。', '이 채팅은 보관되었습니다.', 'Dieser Chat ist archiviert.', 'Este chat está archivado.', 'Этот чат в архиве.', 'Cuộc trò chuyện này đã được lưu trữ.', 'Este chat está arquivado.', 'Bu sohbet arşivlendi.', 'แชทนี้ถูกเก็บถาวรแล้ว'],
  ['Show or Hide Plugins', 'Afficher ou masquer les plugins', 'プラグインの表示と非表示', '플러그인 표시 또는 숨기기', 'Plugins ein- oder ausblenden', 'Mostrar u ocultar plugins', 'Показать или скрыть плагины', 'Hiện hoặc ẩn plugin', 'Mostrar ou ocultar plugins', 'Eklentileri Göster veya Gizle', 'แสดงหรือซ่อนปลั๊กอิน'],
  ['Pin Tab', 'Épingler l’onglet', 'タブをピン留め', '탭 고정', 'Tab anheften', 'Fijar pestaña', 'Закрепить вкладку', 'Ghim tab', 'Fixar aba', 'Sekmeyi Sabitle', 'ปักหมุดแท็บ'],
  ['Unpin Tab', 'Désépingler l’onglet', 'タブのピン留めを解除', '탭 고정 해제', 'Tab loslösen', 'Desfijar pestaña', 'Открепить вкладку', 'Bỏ ghim tab', 'Desafixar aba', 'Sekmenin Sabitlemesini Kaldır', 'เลิกปักหมุดแท็บ'],
  ['Keep Open', 'Garder ouvert', '開いたままにする', '열린 상태 유지', 'Offen halten', 'Mantener abierta', 'Оставить открытой', 'Giữ mở', 'Manter aberta', 'Açık Tut', 'เปิดค้างไว้'],
  ['Close Other Tabs', 'Fermer les autres onglets', '他のタブを閉じる', '다른 탭 닫기', 'Andere Tabs schließen', 'Cerrar otras pestañas', 'Закрыть другие вкладки', 'Đóng các tab khác', 'Fechar outras abas', 'Diğer Sekmeleri Kapat', 'ปิดแท็บอื่น'],
  ['Close Tabs to the Left', 'Fermer les onglets à gauche', '左側のタブを閉じる', '왼쪽 탭 닫기', 'Tabs links schließen', 'Cerrar pestañas a la izquierda', 'Закрыть вкладки слева', 'Đóng các tab bên trái', 'Fechar abas à esquerda', 'Soldaki Sekmeleri Kapat', 'ปิดแท็บทางซ้าย'],
  ['Close Tabs to the Right', 'Fermer les onglets à droite', '右側のタブを閉じる', '오른쪽 탭 닫기', 'Tabs rechts schließen', 'Cerrar pestañas a la derecha', 'Закрыть вкладки справа', 'Đóng các tab bên phải', 'Fechar abas à direita', 'Sağdaki Sekmeleri Kapat', 'ปิดแท็บทางขวา'],
  ['Continue as a New Conversation', 'Continuer dans une nouvelle conversation', '新しい会話として続ける', '새 대화로 계속하기', 'Als neue Unterhaltung fortsetzen', 'Continuar como conversación nueva', 'Продолжить как новый диалог', 'Tiếp tục dưới dạng hội thoại mới', 'Continuar como nova conversa', 'Yeni Sohbet Olarak Devam Et', 'ดำเนินการต่อเป็นบทสนทนาใหม่'],
  ['Cannot continue as a new conversation during Battle Mode — end the battle first', 'Impossible de continuer dans une nouvelle conversation pendant le mode Battle — terminez d’abord le duel', 'バトルモード中は新しい会話として続けられません。先にバトルを終了してください', '배틀 모드 중에는 새 대화로 계속할 수 없습니다. 먼저 배틀을 종료하세요', 'Kann im Battle-Modus nicht als neue Unterhaltung fortgesetzt werden — beende zuerst den Vergleich', 'No se puede continuar como conversación nueva durante el modo Battle; termina el combate primero', 'Нельзя продолжить как новый диалог в режиме Battle — сначала завершите сравнение', 'Không thể tiếp tục thành hội thoại mới khi đang ở chế độ Battle — hãy kết thúc trước', 'Não é possível continuar como nova conversa durante o modo Battle — encerre a disputa primeiro', 'Battle Modu sırasında yeni sohbet olarak devam edilemez — önce karşılaştırmayı bitirin', 'ไม่สามารถดำเนินการต่อเป็นบทสนทนาใหม่ระหว่างโหมด Battle ได้ กรุณาจบการแข่งขันก่อน'],
  ["Cannot continue a subagent's side question as a new conversation", 'Impossible de continuer la question annexe d’un sous-agent dans une nouvelle conversation', 'サブエージェントのサイド質問は新しい会話として続けられません', '하위 에이전트의 사이드 질문은 새 대화로 계속할 수 없습니다', 'Die Nebenfrage eines Subagenten kann nicht als neue Unterhaltung fortgesetzt werden', 'No se puede continuar la consulta lateral de un subagente como conversación nueva', 'Побочный вопрос субагента нельзя продолжить как новый диалог', 'Không thể tiếp tục câu hỏi phụ của tác nhân phụ thành hội thoại mới', 'Não é possível continuar a pergunta paralela de um subagente como nova conversa', 'Bir alt aracının yan sorusu yeni sohbet olarak devam ettirilemez', 'ไม่สามารถนำคำถามเสริมของซับเอเจนต์ไปดำเนินการต่อเป็นบทสนทนาใหม่ได้'],
  ['Cannot continue as a new conversation while side question is running', 'Impossible de continuer dans une nouvelle conversation tant que la question annexe est en cours', 'サイド質問の実行中は新しい会話として続けられません', '사이드 질문이 실행 중일 때는 새 대화로 계속할 수 없습니다', 'Kann nicht als neue Unterhaltung fortgesetzt werden, solange die Nebenfrage läuft', 'No se puede continuar como conversación nueva mientras la consulta lateral está en curso', 'Нельзя продолжить как новый диалог, пока побочный вопрос выполняется', 'Không thể tiếp tục thành hội thoại mới khi câu hỏi phụ đang chạy', 'Não é possível continuar como nova conversa enquanto a pergunta paralela estiver em execução', 'Yan soru çalışırken yeni sohbet olarak devam edilemez', 'ไม่สามารถดำเนินการต่อเป็นบทสนทนาใหม่ขณะที่คำถามเสริมกำลังทำงานอยู่'],
  ['Continue in Current Workspace', 'Continuer dans l’espace de travail actuel', '現在のワークスペースで続ける', '현재 작업 영역에서 계속', 'Im aktuellen Arbeitsbereich fortsetzen', 'Continuar en el espacio de trabajo actual', 'Продолжить в текущей рабочей области', 'Tiếp tục trong workspace hiện tại', 'Continuar no espaço de trabalho atual', 'Mevcut Çalışma Alanında Devam Et', 'ทำต่อในเวิร์กสเปซปัจจุบัน'],
  ['Continue in Shared Workspace', 'Continuer dans l’espace de travail partagé', '共有ワークスペースで続ける', '공유 작업 영역에서 계속', 'Im geteilten Arbeitsbereich fortsetzen', 'Continuar en el espacio de trabajo compartido', 'Продолжить в общей рабочей области', 'Tiếp tục trong workspace dùng chung', 'Continuar no espaço de trabalho compartilhado', 'Paylaşılan Çalışma Alanında Devam Et', 'ทำต่อในเวิร์กสเปซที่ใช้ร่วมกัน'],
  ['Continue in New Workspace', 'Continuer dans un nouvel espace de travail', '新しいワークスペースで続ける', '새 작업 영역에서 계속', 'In neuem Arbeitsbereich fortsetzen', 'Continuar en un nuevo espacio de trabajo', 'Продолжить в новой рабочей области', 'Tiếp tục trong workspace mới', 'Continuar em um novo espaço de trabalho', 'Yeni Çalışma Alanında Devam Et', 'ทำต่อในเวิร์กสเปซใหม่'],
  ['Failed to delete side question', 'Échec de la suppression de la question annexe', 'サイド質問の削除に失敗しました', '사이드 질문 삭제 실패', 'Nebenfrage konnte nicht gelöscht werden', 'No se pudo eliminar la consulta lateral', 'Не удалось удалить побочный вопрос', 'Không thể xóa câu hỏi phụ', 'Falha ao excluir pergunta paralela', 'Yan soru silinemedi', 'ลบคำถามเสริมไม่สำเร็จ'],
  ['Failed to start side question', 'Échec du démarrage de la question annexe', 'サイド質問の開始に失敗しました', '사이드 질문 시작 실패', 'Nebenfrage konnte nicht gestartet werden', 'No se pudo iniciar la consulta lateral', 'Не удалось начать побочный вопрос', 'Không thể bắt đầu câu hỏi phụ', 'Falha ao iniciar pergunta paralela', 'Yan soru başlatılamadı', 'เริ่มคำถามเสริมไม่สำเร็จ'],
  ['Open side-by-side view', 'Ouvrir en vue côte à côte', '並列表示を開く', '나란히 보기 열기', 'Nebeneinander-Ansicht öffnen', 'Abrir vista en paralelo', 'Открыть рядом', 'Mở chế độ xem song song', 'Abrir visualização lado a lado', 'Yan yana görünümü aç', 'เปิดมุมมองเคียงข้าง'],
  ['Forked from', 'Dérivé de', '分岐元', '분기 원본', 'Abgezweigt von', 'Bifurcado de', 'Ответвлено от', 'Tách nhánh từ', 'Ramificado de', 'Şuradan dallandı', 'แยกสาขาจาก'],
  ['Coordinator settings', 'Paramètres du coordinateur', 'コーディネーター設定', '코디네이터 설정', 'Koordinator-Einstellungen', 'Configuración del coordinador', 'Настройки координатора', 'Cài đặt Coordinator', 'Configurações do coordenador', 'Koordinatör ayarları', 'การตั้งค่าผู้ประสานงาน'],
  ['Open on phone', 'Ouvrir sur téléphone', 'スマートフォンで開く', '휴대폰에서 열기', 'Auf Smartphone öffnen', 'Abrir en el teléfono', 'Открыть на телефоне', 'Mở trên điện thoại', 'Abrir no celular', 'Telefonda aç', 'เปิดบนโทรศัพท์'],
  ['Open on another device', 'Ouvrir sur un autre appareil', '別のデバイスで開く', '다른 기기에서 열기', 'Auf anderem Gerät öffnen', 'Abrir en otro dispositivo', 'Открыть на другом устройстве', 'Mở trên thiết bị khác', 'Abrir em outro dispositivo', 'Başka bir cihazda aç', 'เปิดบนอุปกรณ์อื่น'],
  ['Pick up this remote conversation on your phone or in any browser. Scan the QR code or open the link below.', 'Reprenez cette conversation distante sur votre téléphone ou dans un navigateur. Scannez le code QR ou ouvrez le lien ci-dessous.', 'スマートフォンやブラウザからこのリモート会話の続きを開けます。QR コードをスキャンするか下のリンクを開いてください。', '휴대폰이나 브라우저에서 이 원격 대화를 이어서 진행하세요. QR 코드를 스캔하거나 아래 링크를 여세요.', 'Setze diese Remote-Unterhaltung auf dem Smartphone oder im Browser fort. Scanne den QR-Code oder öffne den Link unten.', 'Continúa esta conversación remota en tu teléfono o en cualquier navegador. Escanea el código QR o abre el enlace de abajo.', 'Продолжите этот удалённый диалог на телефоне или в любом браузере. Отсканируйте QR-код или откройте ссылку ниже.', 'Tiếp tục cuộc trò chuyện từ xa này trên điện thoại hoặc bất kỳ trình duyệt nào. Quét mã QR hoặc mở liên kết bên dưới.', 'Continue esta conversa remota no celular ou em qualquer navegador. Escaneie o QR code ou abra o link abaixo.', 'Bu uzak sohbete telefonunuzda veya herhangi bir tarayıcıda devam edin. QR kodunu tarayın veya aşağıdaki bağlantıyı açın.', 'สานต่อบทสนทนาระยะไกลนี้บนโทรศัพท์หรือเบราว์เซอร์ใดก็ได้ สแกนคิวอาร์โค้ดหรือเปิดลิงก์ด้านล่าง'],
  ['Conversation copied as Markdown to clipboard', 'Conversation copiée en Markdown dans le presse-papiers', '会話を Markdown としてクリップボードにコピーしました', '대화를 Markdown 형식으로 클립보드에 복사했습니다', 'Unterhaltung als Markdown in die Zwischenablage kopiert', 'Conversación copiada como Markdown al portapapeles', 'Диалог скопирован в буфер обмена в формате Markdown', 'Đã sao chép cuộc trò chuyện dạng Markdown vào bảng nhớ tạm', 'Conversa copiada como Markdown para a área de transferência', 'Sohbet Markdown olarak panoya kopyalandı', 'คัดลอกบทสนทนาเป็น Markdown ไปยังคลิปบอร์ดแล้ว'],
  ['Previous (older) match (Shift+Enter)', 'Occurrence précédente (Shift+Enter)', '前の候補 (Shift+Enter)', '이전 일치 항목 (Shift+Enter)', 'Vorheriger Treffer (Shift+Enter)', 'Coincidencia anterior (Shift+Enter)', 'Предыдущее совпадение (Shift+Enter)', 'Kết quả trước (Shift+Enter)', 'Ocorrência anterior (Shift+Enter)', 'Önceki eşleşme (Shift+Enter)', 'รายการก่อนหน้า (Shift+Enter)'],
  ['Next (newer) match (Enter)', 'Occurrence suivante (Enter)', '次の候補 (Enter)', '다음 일치 항목 (Enter)', 'Nächster Treffer (Enter)', 'Siguiente coincidencia (Enter)', 'Следующее совпадение (Enter)', 'Kết quả tiếp theo (Enter)', 'Próxima ocorrência (Enter)', 'Sonraki eşleşme (Enter)', 'รายการถัดไป (Enter)'],
  ['Close search (Esc)', 'Fermer la recherche (Esc)', '検索を閉じる (Esc)', '검색 닫기 (Esc)', 'Suche schließen (Esc)', 'Cerrar búsqueda (Esc)', 'Закрыть поиск (Esc)', 'Đóng tìm kiếm (Esc)', 'Fechar pesquisa (Esc)', 'Aramayı kapat (Esc)', 'ปิดการค้นหา (Esc)'],
  ['Match Case (Aa)', 'Respecter la casse (Aa)', '大文字と小文字を区別 (Aa)', '대/소문자 구분 (Aa)', 'Groß-/Kleinschreibung beachten (Aa)', 'Coincidir mayúsculas y minúsculas (Aa)', 'Учитывать регистр (Aa)', 'Phân biệt chữ hoa/thường (Aa)', 'Diferenciar maiúsculas/minúsculas (Aa)', 'Büyük/Küçük Harf Eşleştir (Aa)', 'ตรงตามตัวพิมพ์ใหญ่-เล็ก (Aa)'],
  ['Match Whole Word (ab)', 'Mot entier (ab)', '単語単位で一致 (ab)', '단어 단위로 일치 (ab)', 'Ganzes Wort suchen (ab)', 'Solo palabras completas (ab)', 'Слово целиком (ab)', 'Khớp toàn bộ từ (ab)', 'Palavra inteira (ab)', 'Tam Sözcük Eşleştir (ab)', 'ตรงทั้งคำ (ab)'],
  ['Previous Match (Shift+Enter)', 'Occurrence précédente (Shift+Enter)', '前の一致 (Shift+Enter)', '이전 일치 항목 (Shift+Enter)', 'Vorheriger Treffer (Shift+Enter)', 'Coincidencia anterior (Shift+Enter)', 'Предыдущее совпадение (Shift+Enter)', 'Kết quả trước (Shift+Enter)', 'Ocorrência anterior (Shift+Enter)', 'Önceki Eşleşme (Shift+Enter)', 'รายการที่ตรงกันก่อนหน้า (Shift+Enter)'],
  ['Next Match (Enter)', 'Occurrence suivante (Enter)', '次の一致 (Enter)', '다음 일치 항목 (Enter)', 'Nächster Treffer (Enter)', 'Siguiente coincidencia (Enter)', 'Следующее совпадение (Enter)', 'Kết quả tiếp theo (Enter)', 'Próxima ocorrência (Enter)', 'Sonraki Eşleşme (Enter)', 'รายการที่ตรงกันถัดไป (Enter)'],
  ['Close (Escape)', 'Fermer (Échap)', '閉じる (Escape)', '닫기 (Escape)', 'Schließen (Escape)', 'Cerrar (Escape)', 'Закрыть (Escape)', 'Đóng (Escape)', 'Fechar (Escape)', 'Kapat (Escape)', 'ปิด (Escape)'],
  ['No matches on this page.', 'Aucune correspondance sur cette page.', 'このページに一致する項目はありません。', '이 페이지에 일치하는 항목이 없습니다.', 'Keine Treffer auf dieser Seite.', 'No hay coincidencias en esta página.', 'На этой странице совпадений нет.', 'Không có kết quả nào trên trang này.', 'Nenhuma correspondência nesta página.', 'Bu sayfada eşleşme yok.', 'ไม่พบรายการที่ตรงกันในหน้านี้'],
  ['Open conversation', 'Ouvrir la conversation', '会話を開く', '대화 열기', 'Unterhaltung öffnen', 'Abrir conversación', 'Открыть диалог', 'Mở cuộc trò chuyện', 'Abrir conversa', 'Sohbeti aç', 'เปิดบทสนทนา'],
  ['Open in full conversation', 'Ouvrir dans la conversation complète', 'メイン会話で開く', '전체 대화에서 열기', 'In vollständiger Unterhaltung öffnen', 'Abrir en la conversación completa', 'Открыть в полном диалоге', 'Mở trong cuộc trò chuyện đầy đủ', 'Abrir na conversa completa', 'Tam sohbette aç', 'เปิดในบทสนทนาหลัก'],
  ['Previous question', 'Question précédente', '前の質問', '이전 질문', 'Vorherige Frage', 'Pregunta anterior', 'Предыдущий вопрос', 'Câu hỏi trước', 'Pergunta anterior', 'Önceki soru', 'คำถามก่อนหน้า'],
  ['Next question', 'Question suivante', '次の質問', '다음 질문', 'Nächste Frage', 'Siguiente pregunta', 'Следующий вопрос', 'Câu hỏi tiếp theo', 'Próxima pergunta', 'Sonraki soru', 'คำถามถัดไป'],
  ['Search settings', 'Rechercher dans les paramètres', '設定を検索', '설정 검색', 'Einstellungen durchsuchen', 'Buscar en configuración', 'Поиск по настройкам', 'Tìm kiếm cài đặt', 'Pesquisar configurações', 'Ayarlarda ara', 'ค้นหาการตั้งค่า'],
  ['Search tabs, files and more', 'Rechercher des onglets, fichiers et plus', 'タブやファイルなどを検索', '탭, 파일 등 검색', 'Tabs, Dateien und mehr durchsuchen', 'Buscar pestañas, archivos y más', 'Поиск вкладок, файлов и другого', 'Tìm tab, tệp và nhiều hơn nữa', 'Pesquisar abas, arquivos e mais', 'Sekmeleri, dosyaları ve daha fazlasını ara', 'ค้นหาแท็บ ไฟล์ และอื่น ๆ'],
  ['Press Enter to send, Shift+Enter for a new line.', 'Appuyez sur Entrée pour envoyer, Maj+Entrée pour une nouvelle ligne.', 'Enter で送信、Shift+Enter で改行します。', 'Enter 키로 전송하고 Shift+Enter 키로 줄바꿈합니다.', 'Enter zum Senden, Umschalt+Enter für eine neue Zeile.', 'Pulsa Enter para enviar y Mayús+Enter para nueva línea.', 'Нажмите Enter для отправки, Shift+Enter для новой строки.', 'Nhấn Enter để gửi, Shift+Enter để xuống dòng.', 'Pressione Enter para enviar, Shift+Enter para nova linha.', 'Göndermek için Enter, yeni satır için Shift+Enter tuşuna basın.', 'กด Enter เพื่อส่ง กด Shift+Enter เพื่อขึ้นบรรทัดใหม่'],
  ['Press Cmd+Enter to send, Enter for a new line.', 'Appuyez sur Cmd+Entrée pour envoyer, Entrée pour une nouvelle ligne.', 'Cmd+Enter で送信、Enter で改行します。', 'Cmd+Enter 키로 전송하고 Enter 키로 줄바꿈합니다.', 'Cmd+Enter zum Senden, Enter für eine neue Zeile.', 'Pulsa Cmd+Enter para enviar y Enter para nueva línea.', 'Нажмите Cmd+Enter для отправки, Enter для новой строки.', 'Nhấn Cmd+Enter để gửi, Enter để xuống dòng.', 'Pressione Cmd+Enter para enviar, Enter para nova linha.', 'Göndermek için Cmd+Enter, yeni satır için Enter tuşuna basın.', 'กด Cmd+Enter เพื่อส่ง กด Enter เพื่อขึ้นบรรทัดใหม่'],
  ['Press Ctrl+Enter to send, Enter for a new line.', 'Appuyez sur Ctrl+Entrée pour envoyer, Entrée pour une nouvelle ligne.', 'Ctrl+Enter で送信、Enter で改行します。', 'Ctrl+Enter 키로 전송하고 Enter 키로 줄바꿈합니다.', 'Strg+Enter zum Senden, Enter für eine neue Zeile.', 'Pulsa Ctrl+Enter para enviar y Enter para nueva línea.', 'Нажмите Ctrl+Enter для отправки, Enter для новой строки.', 'Nhấn Ctrl+Enter để gửi, Enter để xuống dòng.', 'Pressione Ctrl+Enter para enviar, Enter para nova linha.', 'Göndermek için Ctrl+Enter, yeni satır için Enter tuşuna basın.', 'กด Ctrl+Enter เพื่อส่ง กด Enter เพื่อขึ้นบรรทัดใหม่'],
  ['Terminal commands automatically proceed inside the sandbox. A command that needs to leave the sandbox proceeds only if an agent judges it reversible, and otherwise requests review.', 'Les commandes terminal s’exécutent automatiquement dans le bac à sable. Une commande devant en sortir ne continue que si un agent la juge réversible ; sinon elle demande une validation.', 'サンドボックス内のターミナルコマンドは自動実行されます。サンドボックス外に出る必要があるコマンドは、エージェントが可逆と判断した場合のみ続行し、それ以外は確認を求めます。', '샌드박스 내 터미널 명령은 자동으로 실행됩니다. 샌드박스 밖에서 실행해야 하는 명령은 에이전트가 되돌릴 수 있다고 판단한 경우에만 계속 진행되며, 그렇지 않으면 검토를 요청합니다.', 'Terminalbefehle werden in der Sandbox automatisch ausgeführt. Befehle außerhalb der Sandbox laufen nur weiter, wenn ein Agent sie als umkehrbar einstuft; andernfalls wird eine Prüfung angefordert.', 'Los comandos de terminal avanzan automáticamente dentro del entorno aislado. Si un comando necesita salir de él, solo continúa si un agente lo considera reversible; de lo contrario, pide revisión.', 'Команды терминала в песочнице выполняются автоматически. Команда вне песочницы продолжается только если агент считает её обратимой, иначе запрашивается проверка.', 'Lệnh terminal trong sandbox sẽ tự chạy. Lệnh cần chạy ngoài sandbox chỉ tiếp tục nếu tác nhân đánh giá là có thể hoàn tác, nếu không sẽ yêu cầu phê duyệt.', 'Comandos de terminal executam automaticamente no sandbox. Um comando que precise sair do sandbox só continua se um agente considerá-lo reversível; caso contrário, solicita revisão.', 'Korumalı alan içindeki terminal komutları otomatik devam eder. Korumalı alan dışına çıkması gereken bir komut yalnızca geri alınabilir görülürse devam eder; aksi halde onay ister.', 'คำสั่งเทอร์มินัลภายในแซนด์บ็อกซ์จะทำงานต่อโดยอัตโนมัติ คำสั่งที่ต้องทำงานนอกแซนด์บ็อกซ์จะทำต่อเฉพาะเมื่อเอเจนต์ประเมินว่าย้อนกลับได้ มิฉะนั้นจะขอการตรวจสอบ'],
  ['The agent always asks for confirmation before executing terminal commands (except those in the Allow list).', 'L’agent demande toujours confirmation avant d’exécuter des commandes terminal (sauf celles de la liste autorisée).', 'エージェントはターミナルコマンドを実行する前に必ず確認を求めます（許可リストのコマンドを除く）。', '에이전트는 터미널 명령을 실행하기 전에 항상 확인을 요청합니다(허용 목록에 있는 명령 제외).', 'Der Agent bittet vor der Ausführung von Terminalbefehlen immer um Bestätigung (außer Befehle in der Zulassungsliste).', 'El agente siempre pide confirmación antes de ejecutar comandos de terminal (excepto los de la lista permitida).', 'Агент всегда запрашивает подтверждение перед выполнением команд терминала (кроме списка разрешённых).', 'Tác nhân luôn hỏi xác nhận trước khi chạy lệnh terminal (trừ các lệnh trong danh sách cho phép).', 'O agente sempre pede confirmação antes de executar comandos de terminal (exceto os da lista permitida).', 'Aracı, terminal komutlarını çalıştırmadan önce her zaman onay ister (İzin verilenler listesindekiler hariç).', 'เอเจนต์จะขอการยืนยันก่อนรันคำสั่งเทอร์มินัลทุกครั้ง (ยกเว้นคำสั่งที่อยู่ในรายการอนุญาต)'],
  ['Terminal command automatically proceeds if the command runs inside the sandbox. Otherwise, it requests review.', 'La commande terminal s’exécute automatiquement dans le bac à sable ; sinon elle demande une validation.', 'サンドボックス内で実行されるターミナルコマンドは自動実行され、それ以外は確認を求めます。', '터미널 명령이 샌드박스 내에서 실행되면 자동으로 진행되고, 그렇지 않으면 검토를 요청합니다.', 'Der Terminalbefehl wird innerhalb der Sandbox automatisch ausgeführt; andernfalls wird eine Prüfung angefordert.', 'El comando de terminal continúa automáticamente si se ejecuta dentro del entorno aislado; de lo contrario, pide revisión.', 'Команда терминала выполняется автоматически внутри песочницы; в противном случае запрашивается проверка.', 'Lệnh terminal sẽ tự chạy nếu chạy trong sandbox; nếu không sẽ yêu cầu phê duyệt.', 'O comando de terminal continua automaticamente se rodar no sandbox; caso contrário, solicita revisão.', 'Terminal komutu korumalı alan içinde çalışıyorsa otomatik devam eder; aksi halde onay ister.', 'คำสั่งเทอร์มินัลจะทำต่อโดยอัตโนมัติหากทำงานในแซนด์บ็อกซ์ มิฉะนั้นจะขอการตรวจสอบ'],
  ['Block all browser JavaScript execution.', 'Bloquer toute exécution de JavaScript dans le navigateur.', 'ブラウザでの JavaScript 実行をすべてブロックします。', '모든 브라우저 JavaScript 실행을 차단합니다.', 'Jegliche JavaScript-Ausführung im Browser blockieren.', 'Bloquear toda la ejecución de JavaScript en el navegador.', 'Блокировать выполнение любого JavaScript в браузере.', 'Chặn toàn bộ việc thực thi JavaScript trong trình duyệt.', 'Bloquear toda execução de JavaScript no navegador.', 'Tüm tarayıcı JavaScript yürütmesini engelle.', 'บล็อกการรัน JavaScript ในเบราว์เซอร์ทั้งหมด'],
  ['Allow full browser script execution without prompting.', 'Autoriser l’exécution complète de scripts navigateur sans demander.', '確認なしでブラウザスクリプトの実行をすべて許可します。', '확인 없이 모든 브라우저 스크립트 실행을 허용합니다.', 'Vollständige Ausführung von Browserskripten ohne Rückfrage erlauben.', 'Permitir la ejecución completa de scripts del navegador sin preguntar.', 'Разрешить полное выполнение скриптов в браузере без подтверждения.', 'Cho phép chạy toàn bộ tập lệnh trình duyệt mà không cần hỏi.', 'Permitir execução completa de scripts do navegador sem perguntar.', 'Onay istemeden tüm tarayıcı betiklerinin yürütülmesine izin ver.', 'อนุญาตให้รันสคริปต์เบราว์เซอร์ทั้งหมดโดยไม่ต้องถาม'],
  ['Connect to SSH Host…', 'Se connecter à un hôte SSH…', 'SSH ホストに接続…', 'SSH 호스트에 연결…', 'Mit SSH-Host verbinden…', 'Conectar a host SSH…', 'Подключиться к SSH-хосту…', 'Kết nối máy chủ SSH…', 'Conectar ao host SSH…', 'SSH Ana Bilgisayarına Bağlan…', 'เชื่อมต่อกับโฮสต์ SSH…'],
  ['Stop SSH Server…', 'Arrêter le serveur SSH…', 'SSH サーバーを停止…', 'SSH 서버 중지…', 'SSH-Server stoppen…', 'Detener servidor SSH…', 'Остановить SSH-сервер…', 'Dừng máy chủ SSH…', 'Parar servidor SSH…', 'SSH Sunucusunu Durdur…', 'หยุดเซิร์ฟเวอร์ SSH…'],
  ['Press keys...', 'Appuyez sur les touches…', 'キーを押してください…', '키를 누르세요…', 'Tasten drücken…', 'Pulsa teclas…', 'Нажмите клавиши…', 'Nhấn phím…', 'Pressione as teclas…', 'Tuşlara basın…', 'กดปุ่ม…'],
  ['On a schedule', 'Selon un calendrier', 'スケジュール実行', '일정에 따라', 'Nach Zeitplan', 'Según un horario', 'По расписанию', 'Theo lịch trình', 'Em uma programação', 'Zamanlamaya göre', 'ตามกำหนดเวลา'],
  ['When something happens', 'Lors d’un événement', 'イベント発生時', '이벤트 발생 시', 'Bei einem Ereignis', 'Cuando ocurre algo', 'По событию', 'Khi có sự kiện', 'Quando algo acontecer', 'Bir olay olduğunda', 'เมื่อมีเหตุการณ์เกิดขึ้น'],
  ['Create automation', 'Créer une automatisation', 'オートメーションを作成', '자동화 만들기', 'Automatisierung erstellen', 'Crear automatización', 'Создать автоматизацию', 'Tạo tự động hóa', 'Criar automação', 'Otomasyon oluştur', 'สร้างระบบอัตโนมัติ'],
  ['Creating…', 'Création…', '作成中…', '생성 중…', 'Wird erstellt…', 'Creando…', 'Создание…', 'Đang tạo…', 'Criando…', 'Oluşturuluyor…', 'กำลังสร้าง…'],
  ['Run Now', 'Exécuter maintenant', '今すぐ実行', '지금 실행', 'Jetzt ausführen', 'Ejecutar ahora', 'Запустить сейчас', 'Chạy ngay', 'Executar agora', 'Şimdi Çalıştır', 'รันทันที'],
  ['Run now', 'Exécuter maintenant', '今すぐ実行', '지금 실행', 'Jetzt ausführen', 'Ejecutar ahora', 'Запустить сейчас', 'Chạy ngay', 'Executar agora', 'Şimdi çalıştır', 'รันทันที'],
  ['Change schedule', 'Modifier le calendrier', 'スケジュールを変更', '일정 변경', 'Zeitplan ändern', 'Cambiar horario', 'Изменить расписание', 'Đổi lịch trình', 'Alterar programação', 'Zamanlamayı değiştir', 'เปลี่ยนกำหนดเวลา'],
  ['Change model', 'Changer de modèle', 'モデルを変更', '모델 변경', 'Modell ändern', 'Cambiar modelo', 'Сменить модель', 'Đổi mô hình', 'Alterar modelo', 'Modeli değiştir', 'เปลี่ยนโมเดล'],
  ['Failed to create automation.', 'Échec de la création de l’automatisation.', 'オートメーションの作成に失敗しました。', '자동화를 만들지 못했습니다.', 'Automatisierung konnte nicht erstellt werden.', 'No se pudo crear la automatización.', 'Не удалось создать автоматизацию.', 'Không thể tạo tự động hóa.', 'Falha ao criar automação.', 'Otomasyon oluşturulamadı.', 'สร้างระบบอัตโนมัติไม่สำเร็จ'],
  ['Loading models...', 'Chargement des modèles…', 'モデルを読み込み中…', '모델 불러오는 중…', 'Modelle werden geladen…', 'Cargando modelos…', 'Загрузка моделей…', 'Đang tải mô hình…', 'Carregando modelos…', 'Modeller yükleniyor…', 'กำลังโหลดโมเดล…'],
  ['Add Model', 'Ajouter un modèle', 'モデルを追加', '모델 추가', 'Modell hinzufügen', 'Agregar modelo', 'Добавить модель', 'Thêm mô hình', 'Adicionar modelo', 'Model Ekle', 'เพิ่มโมเดล'],
  ['Custom models are only supported on Linux machines.', 'Les modèles personnalisés sont uniquement pris en charge sur Linux.', 'カスタムモデルは Linux マシンでのみサポートされています。', '사용자 지정 모델은 Linux 기기에서만 지원됩니다.', 'Benutzerdefinierte Modelle werden nur unter Linux unterstützt.', 'Los modelos personalizados solo son compatibles con equipos Linux.', 'Пользовательские модели поддерживаются только на компьютерах с Linux.', 'Mô hình tùy chỉnh chỉ được hỗ trợ trên máy Linux.', 'Modelos personalizados são compatíveis apenas com máquinas Linux.', 'Özel modeller yalnızca Linux makinelerde desteklenir.', 'โมเดลแบบกำหนดเองรองรับเฉพาะเครื่อง Linux เท่านั้น'],
  ['See Activity', 'Voir l’activité', 'アクティビティを見る', '활동 보기', 'Aktivität anzeigen', 'Ver actividad', 'Посмотреть активность', 'Xem hoạt động', 'Ver atividade', 'Etkinliği Gör', 'ดูกิจกรรม'],
  ['Get More AI Credits', 'Obtenir plus de crédits IA', 'AI クレジットを追加', 'AI 크레딧 추가 구매', 'Mehr KI-Guthaben erhalten', 'Obtener más créditos de IA', 'Получить больше AI-кредитов', 'Mua thêm tín dụng AI', 'Obter mais créditos de IA', 'Daha Fazla Yapay Zeka Kredisi Al', 'รับเครดิต AI เพิ่มเติม'],
  ['View plans', 'Voir les forfaits', 'プランを見る', '요금제 보기', 'Tarife ansehen', 'Ver planes', 'Посмотреть тарифы', 'Xem các gói', 'Ver planos', 'Planları görüntüle', 'ดูแพ็กเกจ'],
  ['Higher limits on AI Pro', 'Limites supérieures avec AI Pro', 'AI Pro で上限を拡大', 'AI Pro로 더 높은 한도 이용', 'Höhere Limits mit AI Pro', 'Límites más altos con AI Pro', 'Более высокие лимиты в AI Pro', 'Giới hạn cao hơn với AI Pro', 'Limites maiores no AI Pro', 'AI Pro ile daha yüksek limitler', 'ขีดจำกัดที่สูงขึ้นใน AI Pro'],
  ['Higher limits on AI Ultra', 'Limites supérieures avec AI Ultra', 'AI Ultra で上限を拡大', 'AI Ultra로 더 높은 한도 이용', 'Höhere Limits mit AI Ultra', 'Límites más altos con AI Ultra', 'Более высокие лимиты в AI Ultra', 'Giới hạn cao hơn với AI Ultra', 'Limites maiores no AI Ultra', 'AI Ultra ile daha yüksek limitler', 'ขีดจำกัดที่สูงขึ้นใน AI Ultra'],
  ['Upgrade for highest rate limits', 'Passez à l’offre supérieure pour les limites maximales', 'アップグレードして最高の上限を利用', '업그레이드하여 최고 사용 한도 이용', 'Für maximale Nutzungslimits upgraden', 'Mejora tu plan para obtener los límites máximos', 'Перейдите на старший тариф для максимальных лимитов', 'Nâng cấp để có giới hạn cao nhất', 'Faça upgrade para os maiores limites', 'En yüksek kullanım limitleri için yükseltin', 'อัปเกรดเพื่อรับขีดจำกัดสูงสุด'],
  ['Uncommitted', 'Non validé', '未コミット', '커밋되지 않음', 'Nicht committet', 'Sin confirmar', 'Не зафиксировано', 'Chưa commit', 'Não confirmado', 'Commit edilmemiş', 'ยังไม่คอมมิต'],
  ['Branch', 'Branche', 'ブランチ', '브랜치', 'Zweig', 'Rama', 'Ветка', 'Nhánh', 'Ramificação', 'Dal', 'สาขา'],
  ['For Turn', 'Pour ce tour', 'このターンの変更', '현재 턴 변경', 'Für diesen Durchgang', 'De este turno', 'За этот шаг', 'Trong lượt này', 'Deste turno', 'Bu Tur İçin', 'สำหรับรอบนี้'],
  ['Changes', 'Modifications', '変更', '변경 사항', 'Änderungen', 'Cambios', 'Изменения', 'Thay đổi', 'Alterações', 'Değişiklikler', 'การเปลี่ยนแปลง'],
  ['Staged index changes and working tree changes', 'Modifications indexées et du répertoire de travail', 'ステージ済みおよび作業ツリーの変更', '스테이징된 변경 및 작업 트리 변경 사항', 'Bereitgestellte Index- und Arbeitsbaumänderungen', 'Cambios preparados en el índice y en el árbol de trabajo', 'Индексированные изменения и изменения в рабочем дереве', 'Thay đổi đã stage và trong cây làm việc', 'Alterações preparadas no índice e na árvore de trabalho', 'Hazırlanan dizin ve çalışma ağacı değişiklikleri', 'การเปลี่ยนแปลงที่สเตจแล้วและในเวิร์กกิ้งทรี'],
  ['All changes since the branch point', 'Toutes les modifications depuis le point de branchement', 'ブランチ作成時点以降のすべての変更', '분기 시점 이후의 모든 변경 사항', 'Alle Änderungen seit dem Verzweigungspunkt', 'Todos los cambios desde el punto de ramificación', 'Все изменения с момента создания ветки', 'Mọi thay đổi kể từ điểm tạo nhánh', 'Todas as alterações desde o ponto de ramificação', 'Dal noktasından bu yana tüm değişiklikler', 'การเปลี่ยนแปลงทั้งหมดตั้งแต่จุดแยกสาขา'],
  ['Staged Changes', 'Modifications indexées', 'ステージ済みの変更', '스테이징된 변경 사항', 'Bereitgestellte Änderungen', 'Cambios preparados', 'Индексированные изменения', 'Thay đổi đã stage', 'Alterações preparadas', 'Hazırlanan Değişiklikler', 'การเปลี่ยนแปลงที่สเตจแล้ว'],
  ['Stage change', 'Indexer la modification', '変更をステージ', '변경 사항 스테이징', 'Änderung bereitstellen', 'Preparar cambio', 'Индексировать изменение', 'Stage thay đổi', 'Preparar alteração', 'Değişikliği hazırla', 'สเตจการเปลี่ยนแปลง'],
  ['Unstage change', 'Retirer de l’index', 'ステージを解除', '스테이징 취소', 'Bereitstellung aufheben', 'Quitar de preparación', 'Убрать из индекса', 'Bỏ stage thay đổi', 'Desfazer preparação', 'Hazırlamayı geri al', 'ยกเลิกการสเตจ'],
  ['Discard unstaged changes', 'Annuler les modifications non indexées', '未ステージの変更を破棄', '스테이징되지 않은 변경 사항 버리기', 'Nicht bereitgestellte Änderungen verwerfen', 'Descartar cambios sin preparar', 'Отменить неиндексированные изменения', 'Hủy các thay đổi chưa stage', 'Descartar alterações não preparadas', 'Hazırlanmamış değişiklikleri yoksay', 'ละทิ้งการเปลี่ยนแปลงที่ยังไม่ได้สเตจ'],
  ['Commit succeeded', 'Validation réussie', 'コミットに成功しました', '커밋 완료', 'Commit erfolgreich', 'Commit completado', 'Коммит выполнен', 'Commit thành công', 'Commit concluído', 'Commit başarılı', 'คอมมิตสำเร็จ'],
  ['Failed to Commit', 'Échec du commit', 'コミットに失敗しました', '커밋 실패', 'Commit fehlgeschlagen', 'Error al hacer commit', 'Не удалось выполнить коммит', 'Commit thất bại', 'Falha ao fazer commit', 'Commit başarısız', 'คอมมิตไม่สำเร็จ'],
  ['Failed to Amend', 'Échec de l’amendement', 'コミットの修正に失敗しました', '커밋 수정 실패', 'Amend fehlgeschlagen', 'Error al enmendar commit', 'Не удалось изменить коммит', 'Sửa commit thất bại', 'Falha ao emendar commit', 'Commit düzeltme başarısız', 'แก้ไขคอมมิตไม่สำเร็จ'],
  ['Push succeeded', 'Push réussi', 'プッシュに成功しました', '푸시 완료', 'Push erfolgreich', 'Push completado', 'Отправка выполнена', 'Push thành công', 'Push concluído', 'Push başarılı', 'พุชสำเร็จ'],
  ['Failed to Push', 'Échec du push', 'プッシュに失敗しました', '푸시 실패', 'Push fehlgeschlagen', 'Error al hacer push', 'Не удалось выполнить push', 'Push thất bại', 'Falha ao fazer push', 'Push başarısız', 'พุชไม่สำเร็จ'],
  ['Failed to Generate Commit Message', 'Échec de la génération du message de commit', 'コミットメッセージの生成に失敗しました', '커밋 메시지 생성 실패', 'Commit-Nachricht konnte nicht erstellt werden', 'Error al generar el mensaje de commit', 'Не удалось создать сообщение коммита', 'Không thể tạo thông điệp commit', 'Falha ao gerar mensagem de commit', 'Commit mesajı oluşturulamadı', 'สร้างข้อความคอมมิตไม่สำเร็จ'],
  ['Local Checkout', 'Copie locale', 'ローカルチェックアウト', '로컬 체크아웃', 'Lokaler Checkout', 'Copia local', 'Локальная рабочая копия', 'Bản checkout cục bộ', 'Checkout local', 'Yerel Kopya', 'เช็กเอาต์ในเครื่อง'],
  ['New Worktree', 'Nouveau worktree', '新しいワークツリー', '새 워크트리', 'Neuer Worktree', 'Nuevo árbol de trabajo', 'Новый worktree', 'Worktree mới', 'Novo worktree', 'Yeni Çalışma Ağacı', 'เวิร์กทรีใหม่'],
  ['Keeps working in this folder. Nothing is copied.', 'Continue de travailler dans ce dossier. Rien n’est copié.', 'このフォルダで作業を続けます。コピーは作成されません。', '이 폴더에서 계속 작업합니다. 복사본을 만들지 않습니다.', 'Arbeitet in diesem Ordner weiter. Es wird nichts kopiert.', 'Sigue trabajando en esta carpeta. No se copia nada.', 'Продолжает работу в этой папке. Ничего не копируется.', 'Tiếp tục làm việc trong thư mục này. Không sao chép gì cả.', 'Continua trabalhando nesta pasta. Nada é copiado.', 'Bu klasörde çalışmaya devam eder. Hiçbir şey kopyalanmaz.', 'ทำงานต่อในโฟลเดอร์นี้โดยไม่คัดลอกไฟล์'],
  ['Creates a git worktree of this repository, with a working copy of its own.', 'Crée un worktree git de ce dépôt avec sa propre copie de travail.', 'このリポジトリの独立した作業コピーとなる Git ワークツリーを作成します。', '이 저장소의 독립된 작업 복사본을 가진 Git 워크트리를 만듭니다.', 'Erstellt einen Git-Worktree dieses Repositorys mit eigener Arbeitskopie.', 'Crea un árbol de trabajo de Git de este repositorio con su propia copia de trabajo.', 'Создаёт git worktree этого репозитория с отдельной рабочей копией.', 'Tạo một git worktree của kho này với bản làm việc riêng.', 'Cria um git worktree deste repositório com sua própria cópia de trabalho.', 'Bu deponun kendine ait çalışma kopyasına sahip bir git çalışma ağacı oluşturur.', 'สร้าง git worktree ของรีโพนี้พร้อมสำเนาการทำงานแยกต่างหาก'],
  ['Worktrees are a git feature. This folder is shared as is.', 'Les worktrees sont une fonctionnalité git. Ce dossier est partagé tel quel.', 'ワークツリーは Git の機能です。このフォルダはそのまま共有されます。', '워크트리는 Git 기능입니다. 이 폴더는 그대로 공유됩니다.', 'Worktrees sind eine Git-Funktion. Dieser Ordner wird unverändert geteilt.', 'Los árboles de trabajo son una función de Git. Esta carpeta se comparte tal cual.', 'Worktree — функция Git. Эта папка используется напрямую.', 'Worktree là tính năng của Git. Thư mục này được dùng chung nguyên trạng.', 'Worktrees são um recurso do Git. Esta pasta é compartilhada como está.', 'Çalışma ağaçları bir Git özelliğidir. Bu klasör olduğu gibi paylaşılır.', 'Worktree เป็นฟีเจอร์ของ Git โฟลเดอร์นี้จะถูกใช้งานร่วมกันตามเดิม'],
  ['Failed to create worktree', 'Échec de la création du worktree', 'ワークツリーの作成に失敗しました', '워크트리 생성 실패', 'Worktree konnte nicht erstellt werden', 'No se pudo crear el árbol de trabajo', 'Не удалось создать worktree', 'Không thể tạo worktree', 'Falha ao criar worktree', 'Çalışma ağacı oluşturulamadı', 'สร้าง worktree ไม่สำเร็จ'],
  ['Merge Conflict', 'Conflit de fusion', 'マージ競合', '병합 충돌', 'Merge-Konflikt', 'Conflicto de fusión', 'Конфликт слияния', 'Xung đột hợp nhất', 'Conflito de mesclagem', 'Birleştirme Çakışması', 'ข้อขัดแย้งในการผสาน'],
  ['Themes', 'Thèmes', 'テーマ', '테마', 'Designs', 'Temas', 'Темы', 'Giao diện', 'Temas', 'Temalar', 'ธีม'],
  ['Bundles', 'Packs', 'バンドル', '번들', 'Pakete', 'Paquetes', 'Наборы', 'Gói mở rộng', 'Pacotes', 'Paketler', 'ชุดปลั๊กอิน'],
  ['Loading installed plugins...', 'Chargement des plugins installés…', 'インストール済みプラグインを読み込み中…', '설치된 플러그인 불러오는 중…', 'Installierte Plugins werden geladen…', 'Cargando plugins instalados…', 'Загрузка установленных плагинов…', 'Đang tải các plugin đã cài…', 'Carregando plugins instalados…', 'Yüklü eklentiler yükleniyor…', 'กำลังโหลดปลั๊กอินที่ติดตั้งไว้…'],
  ['No matching plugins found.', 'Aucun plugin correspondant trouvé.', '一致するプラグインが見つかりません。', '일치하는 플러그인이 없습니다.', 'Keine passenden Plugins gefunden.', 'No se encontraron plugins coincidentes.', 'Подходящие плагины не найдены.', 'Không tìm thấy plugin phù hợp.', 'Nenhum plugin correspondente encontrado.', 'Eşleşen eklenti bulunamadı.', 'ไม่พบปลั๊กอินที่ตรงกัน'],
  ['Sign in to finish setting up this plugin.', 'Connectez-vous pour terminer la configuration de ce plugin.', 'サインインしてこのプラグインの設定を完了してください。', '로그인하여 이 플러그인 설정을 완료하세요.', 'Melde dich an, um die Einrichtung dieses Plugins abzuschließen.', 'Inicia sesión para terminar de configurar este plugin.', 'Войдите, чтобы завершить настройку этого плагина.', 'Đăng nhập để hoàn tất thiết lập plugin này.', 'Faça login para concluir a configuração deste plugin.', 'Bu eklentinin kurulumunu tamamlamak için oturum açın.', 'ลงชื่อเข้าใช้เพื่อตั้งค่าปลั๊กอินนี้ให้เสร็จสิ้น'],
  ['Disabled. Open the plugin page to finish setup.', 'Désactivé. Ouvrez la page du plugin pour terminer la configuration.', '無効です。プラグインページを開いて設定を完了してください。', '비활성화됨. 플러그인 페이지를 열어 설정을 완료하세요.', 'Deaktiviert. Öffne die Plugin-Seite, um die Einrichtung abzuschließen.', 'Desactivado. Abre la página del plugin para terminar la configuración.', 'Отключено. Откройте страницу плагина для завершения настройки.', 'Đã tắt. Mở trang plugin để hoàn tất thiết lập.', 'Desativado. Abra a página do plugin para concluir a configuração.', 'Devre dışı. Kurulumu tamamlamak için eklenti sayfasını açın.', 'ปิดใช้งานอยู่ เปิดหน้าปลั๊กอินเพื่อตั้งค่าให้เสร็จสิ้น'],
  ['Disabled. Open Details to finish setup or enable.', 'Désactivé. Ouvrez Détails pour terminer la configuration ou l’activer.', '無効です。詳細を開いて設定を完了するか有効にしてください。', '비활성화됨. 세부 정보를 열어 설정을 완료하거나 활성화하세요.', 'Deaktiviert. Öffne Details, um die Einrichtung abzuschließen oder es zu aktivieren.', 'Desactivado. Abre Detalles para terminar la configuración o activarlo.', 'Отключено. Откройте «Подробнее», чтобы завершить настройку или включить.', 'Đã tắt. Mở Chi tiết để hoàn tất thiết lập hoặc bật.', 'Desativado. Abra Detalhes para concluir a configuração ou ativar.', 'Devre dışı. Kurulumu tamamlamak veya etkinleştirmek için Ayrıntıları açın.', 'ปิดใช้งานอยู่ เปิดรายละเอียดเพื่อตั้งค่าให้เสร็จสิ้นหรือเปิดใช้งาน'],
  ['No plugin loads from this folder.', 'Aucun plugin n’est chargé depuis ce dossier.', 'このフォルダから読み込まれるプラグインはありません。', '이 폴더에서 불러온 플러그인이 없습니다.', 'Aus diesem Ordner wird kein Plugin geladen.', 'No se carga ningún plugin desde esta carpeta.', 'Из этой папки не загружается ни один плагин.', 'Không có plugin nào được tải từ thư mục này.', 'Nenhum plugin é carregado desta pasta.', 'Bu klasörden hiçbir eklenti yüklenmiyor.', 'ไม่มีปลั๊กอินที่โหลดจากโฟลเดอร์นี้'],
  ['Changes plugins can make without asking.', 'Modifications que les plugins peuvent effectuer sans demander.', 'プラグインが確認なしで実行できる変更。', '플러그인이 확인 없이 수행할 수 있는 변경 사항입니다.', 'Änderungen, die Plugins ohne Rückfrage vornehmen dürfen.', 'Cambios que los plugins pueden hacer sin preguntar.', 'Изменения, которые плагины могут вносить без подтверждения.', 'Các thay đổi mà plugin có thể thực hiện mà không cần hỏi.', 'Alterações que os plugins podem fazer sem perguntar.', 'Eklentilerin sormadan yapabileceği değişiklikler.', 'การเปลี่ยนแปลงที่ปลั๊กอินทำได้โดยไม่ต้องถาม'],
  ["Nothing is always allowed. You'll be asked before this plugin makes changes.", 'Rien n’est toujours autorisé. Vous serez sollicité avant que ce plugin n’apporte des modifications.', '常時許可された操作はありません。このプラグインが変更を行う前に確認されます。', '항상 허용된 항목이 없습니다. 이 플러그인이 변경하기 전에 확인을 요청합니다.', 'Nichts ist dauerhaft erlaubt. Vor Änderungen dieses Plugins wirst du gefragt.', 'No hay nada permitido siempre. Se te preguntará antes de que este plugin realice cambios.', 'Нет постоянно разрешённых действий. Перед внесением изменений этим плагином будет запрошено подтверждение.', 'Chưa có quyền nào luôn được phép. Bạn sẽ được hỏi trước khi plugin này thực hiện thay đổi.', 'Nada está sempre permitido. Você será consultado antes de este plugin fazer alterações.', 'Hiçbir şey her zaman izinli değil. Bu eklenti değişiklik yapmadan önce size sorulacaktır.', 'ยังไม่มีรายการที่อนุญาตเสมอ ระบบจะถามคุณก่อนที่ปลั๊กอินนี้จะทำการเปลี่ยนแปลง'],
  ['No MCP servers installed', 'Aucun serveur MCP installé', 'インストール済みの MCP サーバーはありません', '설치된 MCP 서버가 없습니다', 'Keine MCP-Server installiert', 'No hay servidores MCP instalados', 'MCP-серверы не установлены', 'Chưa cài máy chủ MCP nào', 'Nenhum servidor MCP instalado', 'Yüklü MCP sunucusu yok', 'ไม่มีเซิร์ฟเวอร์ MCP ที่ติดตั้งไว้'],
  ['Add MCP', 'Ajouter un MCP', 'MCP を追加', 'MCP 추가', 'MCP hinzufügen', 'Agregar MCP', 'Добавить MCP', 'Thêm MCP', 'Adicionar MCP', 'MCP Ekle', 'เพิ่ม MCP'],
  ['Loading hooks...', 'Chargement des hooks…', 'フックを読み込み中…', '훅 불러오는 중…', 'Hooks werden geladen…', 'Cargando hooks…', 'Загрузка хуков…', 'Đang tải hook…', 'Carregando hooks…', 'Kancalar yükleniyor…', 'กำลังโหลดฮุก…'],
  ['Add Handler', 'Ajouter un gestionnaire', 'ハンドラーを追加', '핸들러 추가', 'Handler hinzufügen', 'Agregar controlador', 'Добавить обработчик', 'Thêm trình xử lý', 'Adicionar manipulador', 'İşleyici Ekle', 'เพิ่มตัวจัดการ'],
  ['Auto-detect (browser defaults)', 'Détection automatique (navigateur par défaut)', '自動検出（ブラウザの既定）', '자동 감지(브라우저 기본값)', 'Automatisch erkennen (Browserstandard)', 'Detección automática (predeterminado del navegador)', 'Автоопределение (по умолчанию браузера)', 'Tự động phát hiện (mặc định trình duyệt)', 'Detecção automática (padrão do navegador)', 'Otomatik algıla (tarayıcı varsayılanı)', 'ตรวจจับอัตโนมัติ (ค่าเริ่มต้นเบราว์เซอร์)'],
  ['Constrain voice dictation to selected languages in priority order. Leave empty to auto-detect.', 'Limiter la dictée vocale aux langues sélectionnées par ordre de priorité. Laisser vide pour détecter automatiquement.', '音声入力を優先順に選択した言語へ限定します。空欄にすると自動検出します。', '음성 받아쓰기를 우선순위에 따라 선택한 언어로 제한합니다. 비워 두면 자동 감지합니다.', 'Sprachdiktat nach Priorität auf ausgewählte Sprachen beschränken. Leer lassen für automatische Erkennung.', 'Limita el dictado por voz a los idiomas seleccionados por orden de prioridad. Déjalo vacío para detección automática.', 'Ограничить голосовой ввод выбранными языками в порядке приоритета. Оставьте пустым для автоопределения.', 'Giới hạn đọc chính tả theo các ngôn ngữ đã chọn theo thứ tự ưu tiên. Để trống để tự động phát hiện.', 'Restringir o ditado por voz aos idiomas selecionados por ordem de prioridade. Deixe vazio para detecção automática.', 'Sesli dikteyi öncelik sırasına göre seçili dillerle sınırla. Otomatik algılama için boş bırakın.', 'จำกัดการพิมพ์ด้วยเสียงเฉพาะภาษาที่เลือกตามลำดับความสำคัญ เว้นว่างไว้เพื่อตรวจจับอัตโนมัติ'],
  ['Save audio recordings', 'Enregistrer les enregistrements audio', '音声録音を保存', '오디오 녹음 저장', 'Audioaufnahmen speichern', 'Guardar grabaciones de audio', 'Сохранять аудиозаписи', 'Lưu bản ghi âm', 'Salvar gravações de áudio', 'Ses kayıtlarını kaydet', 'บันทึกไฟล์เสียง'],
  ['Voice Speed', 'Vitesse de la voix', '音声速度', '음성 속도', 'Sprachgeschwindigkeit', 'Velocidad de voz', 'Скорость речи', 'Tốc độ giọng nói', 'Velocidade da voz', 'Ses Hızı', 'ความเร็วเสียง'],
  ['Duplicate project name', 'Nom de projet en double', 'プロジェクト名が重複しています', '중복된 프로젝트 이름', 'Doppelter Projektname', 'Nombre de proyecto duplicado', 'Дублирующееся название проекта', 'Tên dự án bị trùng', 'Nome de projeto duplicado', 'Yinelenen proje adı', 'ชื่อโปรเจกต์ซ้ำ'],
  ['Duplicate workspace name', 'Nom d’espace de travail en double', 'ワークスペース名が重複しています', '중복된 작업 영역 이름', 'Doppelter Arbeitsbereichsname', 'Nombre de espacio de trabajo duplicado', 'Дублирующееся название рабочей области', 'Tên workspace bị trùng', 'Nome de espaço de trabalho duplicado', 'Yinelenen çalışma alanı adı', 'ชื่อเวิร์กสเปซซ้ำ'],
  ['A project with this name already exists.', 'Un projet portant ce nom existe déjà.', 'この名前のプロジェクトはすでに存在します。', '이 이름의 프로젝트가 이미 있습니다.', 'Ein Projekt mit diesem Namen existiert bereits.', 'Ya existe un proyecto con este nombre.', 'Проект с таким названием уже существует.', 'Đã tồn tại dự án với tên này.', 'Já existe um projeto com este nome.', 'Bu adda bir proje zaten var.', 'มีโปรเจกต์ชื่อนี้อยู่แล้ว'],
  ['Creating project…', 'Création du projet…', 'プロジェクトを作成中…', '프로젝트 생성 중…', 'Projekt wird erstellt…', 'Creando proyecto…', 'Создание проекта…', 'Đang tạo dự án…', 'Criando projeto…', 'Proje oluşturuluyor…', 'กำลังสร้างโปรเจกต์…'],
  ['Creating workspace…', 'Création de l’espace de travail…', 'ワークスペースを作成中…', '작업 영역 생성 중…', 'Arbeitsbereich wird erstellt…', 'Creando espacio de trabajo…', 'Создание рабочей области…', 'Đang tạo workspace…', 'Criando espaço de trabalho…', 'Çalışma alanı oluşturuluyor…', 'กำลังสร้างเวิร์กสเปซ…'],
  ['Failed to archive project', 'Échec de l’archivage du projet', 'プロジェクトのアーカイブに失敗しました', '프로젝트 보관 실패', 'Projekt konnte nicht archiviert werden', 'No se pudo archivar el proyecto', 'Не удалось архивировать проект', 'Không thể lưu trữ dự án', 'Falha ao arquivar o projeto', 'Proje arşivlenemedi', 'เก็บถาวรโปรเจกต์ไม่สำเร็จ'],
  ['Failed to archive workspace', 'Échec de l’archivage de l’espace de travail', 'ワークスペースのアーカイブに失敗しました', '작업 영역 보관 실패', 'Arbeitsbereich konnte nicht archiviert werden', 'No se pudo archivar el espacio de trabajo', 'Не удалось архивировать рабочую область', 'Không thể lưu trữ workspace', 'Falha ao arquivar o espaço de trabalho', 'Çalışma alanı arşivlenemedi', 'เก็บถาวรเวิร์กสเปซไม่สำเร็จ'],
  ['Failed to delete project', 'Échec de la suppression du projet', 'プロジェクトの削除に失敗しました', '프로젝트 삭제 실패', 'Projekt konnte nicht gelöscht werden', 'No se pudo eliminar el proyecto', 'Не удалось удалить проект', 'Không thể xóa dự án', 'Falha ao excluir o projeto', 'Proje silinemedi', 'ลบโปรเจกต์ไม่สำเร็จ'],
  ['Failed to delete workspace', 'Échec de la suppression de l’espace de travail', 'ワークスペースの削除に失敗しました', '작업 영역 삭제 실패', 'Arbeitsbereich konnte nicht gelöscht werden', 'No se pudo eliminar el espacio de trabajo', 'Не удалось удалить рабочую область', 'Không thể xóa workspace', 'Falha ao excluir o espaço de trabalho', 'Çalışma alanı silinemedi', 'ลบเวิร์กสเปซไม่สำเร็จ'],
  ['Failed to unarchive local project', 'Échec du désarchivage du projet local', 'ローカルプロジェクトのアーカイブ解除に失敗しました', '로컬 프로젝트 보관 해제 실패', 'Lokales Projekt konnte nicht wiederhergestellt werden', 'No se pudo desarchivar el proyecto local', 'Не удалось разархивировать локальный проект', 'Không thể bỏ lưu trữ dự án cục bộ', 'Falha ao desarquivar o projeto local', 'Yerel proje arşivden çıkarılamadı', 'ยกเลิกการเก็บถาวรโปรเจกต์ในเครื่องไม่สำเร็จ'],
  ['Failed to refresh credentials', 'Échec de l’actualisation des identifiants', '認証情報の更新に失敗しました', '자격 증명 새로고침 실패', 'Anmeldedaten konnten nicht aktualisiert werden', 'No se pudieron actualizar las credenciales', 'Не удалось обновить учётные данные', 'Không thể làm mới thông tin xác thực', 'Falha ao atualizar credenciais', 'Kimlik bilgileri yenilenemedi', 'รีเฟรชข้อมูลรับรองไม่สำเร็จ'],
  ['Agent settings and permissions for conversations outside of projects.', 'Paramètres d’agent et autorisations pour les conversations hors projet.', 'プロジェクト外の会話に対するエージェント設定と権限。', '프로젝트 외부 대화를 위한 에이전트 설정 및 권한입니다.', 'Agent-Einstellungen und Berechtigungen für Unterhaltungen außerhalb von Projekten.', 'Configuración del agente y permisos para conversaciones fuera de proyectos.', 'Настройки агента и разрешения для диалогов вне проектов.', 'Cài đặt tác nhân và quyền cho các cuộc trò chuyện ngoài dự án.', 'Configurações do agente e permissões para conversas fora de projetos.', 'Projeler dışındaki sohbetler için aracı ayarları ve izinleri.', 'การตั้งค่าเอเจนต์และสิทธิ์สำหรับบทสนทนาที่อยู่นอกโปรเจกต์'],
  ['Agent settings and permissions for conversations outside of workspaces.', 'Paramètres d’agent et autorisations pour les conversations hors espace de travail.', 'ワークスペース外の会話に対するエージェント設定と権限。', '작업 영역 외부 대화를 위한 에이전트 설정 및 권한입니다.', 'Agent-Einstellungen und Berechtigungen für Unterhaltungen außerhalb von Arbeitsbereichen.', 'Configuración del agente y permisos para conversaciones fuera de espacios de trabajo.', 'Настройки агента и разрешения для диалогов вне рабочих областей.', 'Cài đặt tác nhân và quyền cho các cuộc trò chuyện ngoài workspace.', 'Configurações do agente e permissões para conversas fora de espaços de trabalho.', 'Çalışma alanları dışındaki sohbetler için aracı ayarları ve izinleri.', 'การตั้งค่าเอเจนต์และสิทธิ์สำหรับบทสนทนาที่อยู่นอกเวิร์กสเปซ'],
  ['Settings for conversations outside of workspaces.', 'Paramètres des conversations hors espace de travail.', 'ワークスペース外の会話の設定。', '작업 영역 외부 대화 설정입니다.', 'Einstellungen für Unterhaltungen außerhalb von Arbeitsbereichen.', 'Configuración para conversaciones fuera de espacios de trabajo.', 'Настройки для диалогов вне рабочих областей.', 'Cài đặt cho các cuộc trò chuyện ngoài workspace.', 'Configurações para conversas fora de espaços de trabalho.', 'Çalışma alanları dışındaki sohbetlerin ayarları.', 'การตั้งค่าสำหรับบทสนทนาที่อยู่นอกเวิร์กสเปซ'],
  ['Manage workspace folders and settings.', 'Gérer les dossiers et paramètres de l’espace de travail.', 'ワークスペースのフォルダと設定を管理します。', '작업 영역 폴더 및 설정을 관리합니다.', 'Arbeitsbereichsordner und -einstellungen verwalten.', 'Administra carpetas y configuración del espacio de trabajo.', 'Управление папками и настройками рабочей области.', 'Quản lý thư mục và cài đặt của workspace.', 'Gerencie pastas e configurações do espaço de trabalho.', 'Çalışma alanı klasörlerini ve ayarlarını yönetin.', 'จัดการโฟลเดอร์และการตั้งค่าเวิร์กสเปซ'],
  ['Manage project resources and settings.', 'Gérer les ressources et paramètres du projet.', 'プロジェクトのリソースと設定を管理します。', '프로젝트 리소스 및 설정을 관리합니다.', 'Projektressourcen und -einstellungen verwalten.', 'Administra recursos y configuración del proyecto.', 'Управление ресурсами и настройками проекта.', 'Quản lý tài nguyên và cài đặt dự án.', 'Gerencie recursos e configurações do projeto.', 'Proje kaynaklarını ve ayarlarını yönetin.', 'จัดการทรัพยากรและการตั้งค่าโปรเจกต์'],
  ['Manage workspace resources and settings.', 'Gérer les ressources et paramètres de l’espace de travail.', 'ワークスペースのリソースと設定を管理します。', '작업 영역 리소스 및 설정을 관리합니다.', 'Arbeitsbereichsressourcen und -einstellungen verwalten.', 'Administra recursos y configuración del espacio de trabajo.', 'Управление ресурсами и настройками рабочей области.', 'Quản lý tài nguyên và cài đặt của workspace.', 'Gerencie recursos e configurações do espaço de trabalho.', 'Çalışma alanı kaynaklarını ve ayarlarını yönetin.', 'จัดการทรัพยากรและการตั้งค่าเวิร์กสเปซ'],
  ['Manage project folders, agent settings, and permissions.', 'Gérer les dossiers du projet, les paramètres d’agent et les autorisations.', 'プロジェクトのフォルダ、エージェント設定、権限を管理します。', '프로젝트 폴더, 에이전트 설정 및 권한을 관리합니다.', 'Projektordner, Agent-Einstellungen und Berechtigungen verwalten.', 'Administra carpetas del proyecto, configuración del agente y permisos.', 'Управление папками проекта, настройками агента и разрешениями.', 'Quản lý thư mục dự án, cài đặt tác nhân và quyền.', 'Gerencie pastas do projeto, configurações do agente e permissões.', 'Proje klasörlerini, aracı ayarlarını ve izinleri yönetin.', 'จัดการโฟลเดอร์โปรเจกต์ การตั้งค่าเอเจนต์ และสิทธิ์'],
  ['Manage workspace folders, agent settings, and permissions.', 'Gérer les dossiers de l’espace de travail, les paramètres d’agent et les autorisations.', 'ワークスペースのフォルダ、エージェント設定、権限を管理します。', '작업 영역 폴더, 에이전트 설정 및 권한을 관리합니다.', 'Arbeitsbereichsordner, Agent-Einstellungen und Berechtigungen verwalten.', 'Administra carpetas del espacio de trabajo, configuración del agente y permisos.', 'Управление папками рабочей области, настройками агента и разрешениями.', 'Quản lý thư mục workspace, cài đặt tác nhân và quyền.', 'Gerencie pastas do espaço de trabalho, configurações do agente e permissões.', 'Çalışma alanı klasörlerini, aracı ayarlarını ve izinleri yönetin.', 'จัดการโฟลเดอร์เวิร์กสเปซ การตั้งค่าเอเจนต์ และสิทธิ์'],
  ['Manage project resources, agent settings, and permissions.', 'Gérer les ressources du projet, les paramètres d’agent et les autorisations.', 'プロジェクトのリソース、エージェント設定、権限を管理します。', '프로젝트 리소스, 에이전트 설정 및 권한을 관리합니다.', 'Projektressourcen, Agent-Einstellungen und Berechtigungen verwalten.', 'Administra recursos del proyecto, configuración del agente y permisos.', 'Управление ресурсами проекта, настройками агента и разрешениями.', 'Quản lý tài nguyên dự án, cài đặt tác nhân và quyền.', 'Gerencie recursos do projeto, configurações do agente e permissões.', 'Proje kaynaklarını, aracı ayarlarını ve izinleri yönetin.', 'จัดการทรัพยากรโปรเจกต์ การตั้งค่าเอเจนต์ และสิทธิ์'],
  ['Manage workspace resources, agent settings, and permissions.', 'Gérer les ressources de l’espace de travail, les paramètres d’agent et les autorisations.', 'ワークスペースのリソース、エージェント設定、権限を管理します。', '작업 영역 리소스, 에이전트 설정 및 권한을 관리합니다.', 'Arbeitsbereichsressourcen, Agent-Einstellungen und Berechtigungen verwalten.', 'Administra recursos del espacio de trabajo, configuración del agente y permisos.', 'Управление ресурсами рабочей области, настройками агента и разрешениями.', 'Quản lý tài nguyên workspace, cài đặt tác nhân và quyền.', 'Gerencie recursos do espaço de trabalho, configurações do agente e permissões.', 'Çalışma alanı kaynaklarını, aracı ayarlarını ve izinleri yönetin.', 'จัดการทรัพยากรเวิร์กสเปซ การตั้งค่าเอเจนต์ และสิทธิ์'],
  ['This project overrides your global permission settings.', 'Ce projet remplace vos paramètres d’autorisation globaux.', 'このプロジェクトはグローバル権限設定を上書きします。', '이 프로젝트는 전역 권한 설정을 재정의합니다.', 'Dieses Projekt überschreibt deine globalen Berechtigungseinstellungen.', 'Este proyecto invalida tu configuración global de permisos.', 'Этот проект переопределяет глобальные настройки разрешений.', 'Dự án này ghi đè cài đặt quyền toàn cục của bạn.', 'Este projeto substitui suas configurações globais de permissão.', 'Bu proje genel izin ayarlarınızı geçersiz kılar.', 'โปรเจกต์นี้แทนที่การตั้งค่าสิทธิ์ส่วนกลางของคุณ'],
  ['This workspace overrides your global permission settings.', 'Cet espace de travail remplace vos paramètres d’autorisation globaux.', 'このワークスペースはグローバル権限設定を上書きします。', '이 작업 영역은 전역 권한 설정을 재정의합니다.', 'Dieser Arbeitsbereich überschreibt deine globalen Berechtigungseinstellungen.', 'Este espacio de trabajo invalida tu configuración global de permisos.', 'Эта рабочая область переопределяет глобальные настройки разрешений.', 'Workspace này ghi đè cài đặt quyền toàn cục của bạn.', 'Este espaço de trabalho substitui suas configurações globais de permissão.', 'Bu çalışma alanı genel izin ayarlarınızı geçersiz kılar.', 'เวิร์กสเปซนี้แทนที่การตั้งค่าสิทธิ์ส่วนกลางของคุณ'],
  ['Reply in Thread', 'Répondre dans le fil', 'スレッドで返信', '스레드에 답글 달기', 'Im Thread antworten', 'Responder en el hilo', 'Ответить в ветке', 'Trả lời trong luồng', 'Responder no tópico', 'Konuda Yanıtla', 'ตอบกลับในเธรด'],
  ['Reply in thread', 'Répondre dans le fil', 'スレッドで返信', '스레드에 답글 달기', 'Im Thread antworten', 'Responder en el hilo', 'Ответить в ветке', 'Trả lời trong luồng', 'Responder no tópico', 'Konuda yanıtla', 'ตอบกลับในเธรด'],
  ['Remove from Recent', 'Retirer des éléments récents', '履歴から削除', '최근 항목에서 제거', 'Aus „Zuletzt verwendet“ entfernen', 'Quitar de recientes', 'Убрать из недавних', 'Xóa khỏi gần đây', 'Remover dos recentes', 'Son Kullanılanlardan Kaldır', 'นำออกจากล่าสุด'],
  ['Export artifact', 'Exporter l’artefact', 'アーティファクトをエクスポート', '아티팩트 내보내기', 'Artefakt exportieren', 'Exportar artefacto', 'Экспортировать артефакт', 'Xuất tạo phẩm', 'Exportar artefato', 'Yapıyı dışa aktar', 'ส่งออกอาร์ติแฟกต์'],
  ['Add files', 'Ajouter des fichiers', 'ファイルを追加', '파일 추가', 'Dateien hinzufügen', 'Agregar archivos', 'Добавить файлы', 'Thêm tệp', 'Adicionar arquivos', 'Dosya ekle', 'เพิ่มไฟล์'],
  ['Finalizing...', 'Finalisation…', '仕上げ中…', '마무리 중…', 'Wird abgeschlossen…', 'Finalizando…', 'Завершение…', 'Đang hoàn tất…', 'Finalizando…', 'Tamamlanıyor…', 'กำลังสรุป…'],
  ['Reset to preset', 'Réinitialiser au préréglage', 'プリセットに戻す', '프리셋으로 재설정', 'Auf Voreinstellung zurücksetzen', 'Restablecer al ajuste preestablecido', 'Сбросить к пресету', 'Đặt lại về cài đặt sẵn', 'Redefinir para predefinição', 'Ön ayara sıfırla', 'รีเซ็ตเป็นค่าที่ตั้งไว้'],
  ['Update Available', 'Mise à jour disponible', 'アップデートが利用可能', '업데이트 가능', 'Update verfügbar', 'Actualización disponible', 'Доступно обновление', 'Có bản cập nhật', 'Atualização disponível', 'Güncelleme Mevcut', 'มีอัปเดตพร้อมใช้งาน'],
  ['Cloud Conversation', 'Conversation cloud', 'クラウド会話', '클라우드 대화', 'Cloud-Unterhaltung', 'Conversación en la nube', 'Облачный диалог', 'Hội thoại đám mây', 'Conversa na nuvem', 'Bulut Sohbeti', 'บทสนทนาบนคลาวด์'],
  ['Open Antigravity IDE', 'Ouvrir Antigravity IDE', 'Antigravity IDE を開く', 'Antigravity IDE 열기', 'Antigravity IDE öffnen', 'Abrir Antigravity IDE', 'Открыть Antigravity IDE', 'Mở Antigravity IDE', 'Abrir Antigravity IDE', 'Antigravity IDE’yi Aç', 'เปิด Antigravity IDE'],
  ['Edit in chat', 'Modifier dans la discussion', 'チャットで編集', '채팅에서 편집', 'Im Chat bearbeiten', 'Editar en el chat', 'Редактировать в чате', 'Chỉnh sửa trong trò chuyện', 'Editar no chat', 'Sohbette düzenle', 'แก้ไขในแชท'],
  ['System default app', 'Application système par défaut', 'システムの既定アプリ', '시스템 기본 앱', 'System-Standard-App', 'Aplicación predeterminada del sistema', 'Системное приложение по умолчанию', 'Ứng dụng mặc định của hệ thống', 'App padrão do sistema', 'Sistem varsayılan uygulaması', 'แอปเริ่มต้นของระบบ'],
  ['Toggle Thumbnails', 'Afficher/masquer les miniatures', 'サムネイルを切り替え', '미리보기 전환', 'Miniaturansichten umschalten', 'Mostrar u ocultar miniaturas', 'Переключить миниатюры', 'Bật/tắt hình thu nhỏ', 'Alternar miniaturas', 'Küçük Resimleri Değiştir', 'สลับภาพขนาดย่อ'],
  ['Download PDF', 'Télécharger le PDF', 'PDF をダウンロード', 'PDF 다운로드', 'PDF herunterladen', 'Descargar PDF', 'Скачать PDF', 'Tải xuống PDF', 'Baixar PDF', 'PDF İndir', 'ดาวน์โหลด PDF'],
  ['Click to Open Docs', 'Cliquer pour ouvrir la documentation', 'クリックしてドキュメントを開く', '클릭하여 문서 열기', 'Zum Öffnen der Dokumentation klicken', 'Haz clic para abrir la documentación', 'Нажмите, чтобы открыть документацию', 'Nhấn để mở tài liệu', 'Clique para abrir a documentação', 'Belgeleri Açmak İçin Tıklayın', 'คลิกเพื่อเปิดเอกสาร'],
  ['Interrupt Agent', 'Interrompre l’agent', 'エージェントを中断', '에이전트 중단', 'Agent unterbrechen', 'Interrumpir agente', 'Прервать агента', 'Ngắt tác nhân', 'Interromper agente', 'Aracıyı Kes', 'หยุดเอเจนต์ชั่วคราว'],
  ['Path copied!', 'Chemin copié !', 'パスをコピーしました！', '경로가 복사되었습니다!', 'Pfad kopiert!', '¡Ruta copiada!', 'Путь скопирован!', 'Đã sao chép đường dẫn!', 'Caminho copiado!', 'Yol kopyalandı!', 'คัดลอกเส้นทางแล้ว!'],
  ['Configure what the agent can do in local and cloud conversations.', 'Configurez ce que l’agent peut faire dans les conversations locales et cloud.', 'ローカルおよびクラウド会話でエージェントが実行できる操作を設定します。', '로컬 및 클라우드 대화에서 에이전트가 수행할 수 있는 작업을 설정합니다.', 'Lege fest, was der Agent in lokalen und Cloud-Unterhaltungen tun darf.', 'Configura lo que el agente puede hacer en conversaciones locales y en la nube.', 'Настройте, что агент может делать в локальных и облачных диалогах.', 'Cấu hình những gì tác nhân có thể làm trong hội thoại cục bộ và đám mây.', 'Configure o que o agente pode fazer em conversas locais e na nuvem.', 'Aracının yerel ve bulut sohbetlerinde neler yapabileceğini yapılandırın.', 'กำหนดค่าสิ่งที่เอเจนต์ทำได้ในบทสนทนาในเครื่องและบนคลาวด์'],
  ['Cloud', 'Cloud', 'クラウド', '클라우드', 'Cloud', 'Nube', 'Облако', 'Đám mây', 'Nuvem', 'Bulut', 'คลาวด์'],
  ['Controls permissions for cloud conversations.', 'Contrôle les autorisations des conversations cloud.', 'クラウド会話の権限を制御します。', '클라우드 대화의 권한을 제어합니다.', 'Steuert die Berechtigungen für Cloud-Unterhaltungen.', 'Controla los permisos para las conversaciones en la nube.', 'Управляет разрешениями для облачных диалогов.', 'Kiểm soát quyền cho các cuộc trò chuyện đám mây.', 'Controla as permissões para conversas na nuvem.', 'Bulut sohbetleri için izinleri kontrol eder.', 'ควบคุมสิทธิ์สำหรับบทสนทนาบนคลาวด์'],
  ['Seasonal touches', 'Touches saisonnières', '季節の演出', '시즌 연출', 'Saisonale Akzente', 'Detalles de temporada', 'Сезонные детали', 'Chi tiết theo mùa', 'Toques sazonais', 'Sezonluk dokunuşlar', 'ลูกเล่นตามเทศกาล'],
  ['Small holiday details through Jan 1', 'Petites touches festives jusqu’au 1er janv.', '1 月 1 日までのささやかなホリデー演出', '1월 1일까지 표시되는 소소한 연말 연출', 'Kleine Feiertagsdetails bis 1. Jan.', 'Pequeños detalles festivos hasta el 1 de ene.', 'Небольшие праздничные детали до 1 янв.', 'Các chi tiết lễ hội nhỏ đến ngày 1/1', 'Pequenos detalhes festivos até 1º de jan.', '1 Ocağa kadar küçük tatil detayları', 'รายละเอียดเทศกาลเล็กๆ จนถึง 1 ม.ค.'],
  ['You can upgrade to a higher Google AI Ultra plan to receive the highest rate limits.', 'Vous pouvez passer à un forfait Google AI Ultra supérieur pour bénéficier des limites les plus élevées.', '上位の Google AI Ultra プランにアップグレードすると、最高レベルのレート制限を利用できます。', '더 높은 Google AI Ultra 요금제로 업그레이드하여 최고 수준의 사용량 한도를 받을 수 있습니다.', 'Du kannst auf einen höheren Google AI Ultra-Tarif upgraden, um die höchsten Nutzungslimits zu erhalten.', 'Puedes mejorar a un plan Google AI Ultra superior para recibir los límites más altos.', 'Вы можете перейти на более высокий тариф Google AI Ultra, чтобы получить максимальные лимиты.', 'Bạn có thể nâng cấp lên gói Google AI Ultra cao hơn để nhận hạn mức cao nhất.', 'Você pode fazer upgrade para um plano Google AI Ultra superior para receber os maiores limites.', 'En yüksek kullanım limitleri için daha üst bir Google AI Ultra planına yükseltebilirsiniz.', 'คุณสามารถอัปเกรดเป็นแพ็กเกจ Google AI Ultra ระดับสูงขึ้นเพื่อรับขีดจำกัดสูงสุด'],
  ['API Keys', 'Clés API', 'API キー', 'API 키', 'API-Schlüssel', 'Claves de API', 'API-ключи', 'Khóa API', 'Chaves de API', 'API Anahtarları', 'คีย์ API'],
  ['your Google AI Studio API key', 'votre clé API Google AI Studio', 'Google AI Studio API キー', 'Google AI Studio API 키', 'deinen Google AI Studio API-Schlüssel', 'tu clave API de Google AI Studio', 'свой API-ключ Google AI Studio', 'khóa API Google AI Studio của bạn', 'sua chave de API do Google AI Studio', 'Google AI Studio API anahtarınızı', 'คีย์ API ของ Google AI Studio ของคุณ'],
  ['to use Gemini models at API pricing for chats in Antigravity.', 'pour utiliser les modèles Gemini au tarif API dans les discussions Antigravity.', 'を追加して、Antigravity のチャットで Gemini モデルを API 料金で利用します。', '를 추가하여 Antigravity 채팅에서 API 요금으로 Gemini 모델을 사용하세요.', 'um Gemini-Modelle zu API-Preisen in Antigravity-Chats zu nutzen.', 'para usar modelos Gemini a precio de API en los chats de Antigravity.', 'чтобы использовать модели Gemini по тарифам API в чатах Antigravity.', 'để dùng các mô hình Gemini theo giá API cho hội thoại trong Antigravity.', 'para usar modelos Gemini com preço de API em conversas no Antigravity.', 'ekleyerek Antigravity sohbetlerinde Gemini modellerini API fiyatlandırmasıyla kullanın.', 'เพื่อใช้โมเดล Gemini ในราคา API สำหรับแชทใน Antigravity'],
  ['to use Gemini models at API pricing for chats in this app.', 'pour utiliser les modèles Gemini au tarif API dans les discussions de cette application.', 'を追加して、このアプリのチャットで Gemini モデルを API 料金で利用します。', '를 추가하여 이 앱의 채팅에서 API 요금으로 Gemini 모델을 사용하세요.', 'um Gemini-Modelle zu API-Preisen in Chats dieser App zu nutzen.', 'para usar modelos Gemini a precio de API en los chats de esta aplicación.', 'чтобы использовать модели Gemini по тарифам API в чатах этого приложения.', 'để dùng các mô hình Gemini theo giá API cho hội thoại trong ứng dụng này.', 'para usar modelos Gemini com preço de API em conversas neste aplicativo.', 'ekleyerek bu uygulamadaki sohbetlerde Gemini modellerini API fiyatlandırmasıyla kullanın.', 'เพื่อใช้โมเดล Gemini ในราคา API สำหรับแชทในแอปนี้'],
  ['to use Gemini models at API pricing.', 'pour utiliser les modèles Gemini au tarif API.', 'を追加して、Gemini モデルを API 料金で利用します。', '를 추가하여 API 요금으로 Gemini 모델을 사용하세요.', 'um Gemini-Modelle zu API-Preisen zu nutzen.', 'para usar modelos Gemini a precio de API.', 'чтобы использовать модели Gemini по тарифам API.', 'để dùng các mô hình Gemini theo giá API.', 'para usar modelos Gemini com preço de API.', 'ekleyerek Gemini modellerini API fiyatlandırmasıyla kullanın.', 'เพื่อใช้โมเดล Gemini ในราคา API'],
  ['Gemini API Key', 'Clé API Gemini', 'Gemini API キー', 'Gemini API 키', 'Gemini API-Schlüssel', 'Clave de API de Gemini', 'API-ключ Gemini', 'Khóa API Gemini', 'Chave de API do Gemini', 'Gemini API Anahtarı', 'คีย์ API ของ Gemini'],
  ['Enter API key', 'Saisir la clé API', 'API キーを入力', 'API 키 입력', 'API-Schlüssel eingeben', 'Introduce la clave API', 'Введите API-ключ', 'Nhập khóa API', 'Digite a chave de API', 'API anahtarını girin', 'ป้อนคีย์ API'],
  ['Configure global network secrets and environment variables for your cloud environments.', 'Configurez les secrets réseau globaux et les variables d’environnement pour vos environnements cloud.', 'クラウド環境用のグローバルネットワークシークレットと環境変数を設定します。', '클라우드 환경의 전역 네트워크 시크릿과 환경 변수를 설정합니다.', 'Konfiguriere globale Netzwerk-Secrets und Umgebungsvariablen für deine Cloud-Umgebungen.', 'Configura secretos de red globales y variables de entorno para tus entornos en la nube.', 'Настройте глобальные сетевые секреты и переменные окружения для облачных сред.', 'Cấu hình bí mật mạng toàn cục và biến môi trường cho các môi trường đám mây của bạn.', 'Configure segredos de rede globais e variáveis de ambiente para seus ambientes na nuvem.', 'Bulut ortamlarınız için genel ağ gizli anahtarlarını ve ortam değişkenlerini yapılandırın.', 'กำหนดค่าข้อมูลลับเครือข่ายส่วนกลางและตัวแปรสภาพแวดล้อมสำหรับสภาพแวดล้อมบนคลาวด์ของคุณ'],
  ['Network secrets', 'Secrets réseau', 'ネットワークシークレット', '네트워크 시크릿', 'Netzwerk-Secrets', 'Secretos de red', 'Сетевые секреты', 'Bí mật mạng', 'Segredos de rede', 'Ağ gizli anahtarları', 'ข้อมูลลับเครือข่าย'],
  ['Never exposed inside your environment. Injected by the proxy only on requests to allowed hosts.', 'Jamais exposés dans votre environnement. Injectés par le proxy uniquement dans les requêtes vers les hôtes autorisés.', '環境内部には決して公開されません。許可されたホストへのリクエスト時のみプロキシによって注入されます。', '환경 내부에 절대 노출되지 않습니다. 허용된 호스트로의 요청에만 프록시가 주입합니다.', 'Werden niemals in deiner Umgebung offengelegt. Werden vom Proxy nur bei Anfragen an erlaubte Hosts eingefügt.', 'Nunca se exponen dentro de tu entorno. El proxy los inyecta solo en solicitudes a hosts permitidos.', 'Никогда не раскрываются внутри среды. Подставляются прокси только в запросах к разрешённым хостам.', 'Không bao giờ lộ trong môi trường của bạn. Proxy chỉ chèn vào các yêu cầu tới máy chủ được phép.', 'Nunca expostos dentro do seu ambiente. Injetados pelo proxy apenas em requisições para hosts permitidos.', 'Ortamınızın içinde asla açığa çıkmaz. Proxy tarafından yalnızca izin verilen ana bilgisayarlara yapılan isteklerde enjekte edilir.', 'ไม่เปิดเผยภายในสภาพแวดล้อมของคุณ พร็อกซีจะแทรกเฉพาะคำขอไปยังโฮสต์ที่อนุญาตเท่านั้น'],
  ['Add secret', 'Ajouter un secret', 'シークレットを追加', '시크릿 추가', 'Secret hinzufügen', 'Añadir secreto', 'Добавить секрет', 'Thêm bí mật', 'Adicionar segredo', 'Gizli anahtar ekle', 'เพิ่มข้อมูลลับ'],
  ['+ Add secret', '+ Ajouter un secret', '+ シークレットを追加', '+ 시크릿 추가', '+ Secret hinzufügen', '+ Añadir secreto', '+ Добавить секрет', '+ Thêm bí mật', '+ Adicionar segredo', '+ Gizli anahtar ekle', '+ เพิ่มข้อมูลลับ'],
  ['No global network secrets saved yet.', 'Aucun secret réseau global enregistré pour le moment.', 'グローバルネットワークシークレットはまだ保存されていません。', '저장된 전역 네트워크 시크릿이 아직 없습니다.', 'Noch keine globalen Netzwerk-Secrets gespeichert.', 'Aún no se han guardado secretos de red globales.', 'Глобальные сетевые секреты ещё не сохранены.', 'Chưa có bí mật mạng toàn cục nào được lưu.', 'Nenhum segredo de rede global salvo ainda.', 'Henüz genel ağ gizli anahtarı kaydedilmedi.', 'ยังไม่ได้บันทึกข้อมูลลับเครือข่ายส่วนกลาง'],
  ['Environment variables', 'Variables d’environnement', '環境変数', '환경 변수', 'Umgebungsvariablen', 'Variables de entorno', 'Переменные окружения', 'Biến môi trường', 'Variáveis de ambiente', 'Ortam değişkenleri', 'ตัวแปรสภาพแวดล้อม'],
  ['Available directly inside your environment. Code running in the environment can read these values.', 'Disponibles directement dans votre environnement. Le code exécuté dans l’environnement peut lire ces valeurs.', '環境内部で直接利用できます。環境内で実行されるコードからこれらの値を読み取れます。', '환경 내부에서 직접 사용할 수 있습니다. 환경에서 실행되는 코드가 이 값을 읽을 수 있습니다.', 'Direkt in deiner Umgebung verfügbar. Code in der Umgebung kann diese Werte lesen.', 'Disponibles directamente dentro de tu entorno. El código que se ejecuta en el entorno puede leer estos valores.', 'Доступны напрямую внутри среды. Код, запущенный в среде, может читать эти значения.', 'Có sẵn trực tiếp trong môi trường của bạn. Mã chạy trong môi trường có thể đọc các giá trị này.', 'Disponíveis diretamente dentro do seu ambiente. O código em execução no ambiente pode ler esses valores.', 'Doğrudan ortamınızın içinde kullanılabilir. Ortamda çalışan kod bu değerleri okuyabilir.', 'พร้อมใช้งานโดยตรงภายในสภาพแวดล้อมของคุณ โค้ดที่ทำงานในสภาพแวดล้อมสามารถอ่านค่าเหล่านี้ได้'],
  ['Add variable', 'Ajouter une variable', '変数を追加', '변수 추가', 'Variable hinzufügen', 'Añadir variable', 'Добавить переменную', 'Thêm biến', 'Adicionar variável', 'Değişken ekle', 'เพิ่มตัวแปร'],
  ['+ Add variable', '+ Ajouter une variable', '+ 変数を追加', '+ 변수 추가', '+ Variable hinzufügen', '+ Añadir variable', '+ Добавить переменную', '+ Thêm biến', '+ Adicionar variável', '+ Değişken ekle', '+ เพิ่มตัวแปร'],
  ['No global environment variables saved yet.', 'Aucune variable d’environnement globale enregistrée pour le moment.', 'グローバル環境変数はまだ保存されていません。', '저장된 전역 환경 변수가 아직 없습니다.', 'Noch keine globalen Umgebungsvariablen gespeichert.', 'Aún no se han guardado variables de entorno globales.', 'Глобальные переменные окружения ещё не сохранены.', 'Chưa có biến môi trường toàn cục nào được lưu.', 'Nenhuma variável de ambiente global salva ainda.', 'Henüz genel ortam değişkeni kaydedilmedi.', 'ยังไม่ได้บันทึกตัวแปรสภาพแวดล้อมส่วนกลาง'],
  ['Message from parent agent', 'Message de l’agent parent', '親エージェントからのメッセージ', '상위 에이전트의 메시지', 'Nachricht vom übergeordneten Agenten', 'Mensaje del agente padre', 'Сообщение от родительского агента', 'Tin nhắn từ agent gốc', 'Mensagem do agente pai', 'Üst ajandan mesaj', 'ข้อความจากเอเจนต์หลัก'],
  ['From parent agent', 'De l’agent parent', '親エージェントより', '상위 에이전트로부터', 'Vom übergeordneten Agenten', 'Del agente padre', 'От родительского агента', 'Từ agent gốc', 'Do agente pai', 'Üst ajandan', 'จากเอเจนต์หลัก']
];

const recentNativePatterns = {
  fr: [
    ['^Select Sidebar Item (\\d+)$', 'Sélectionner l’élément $1 de la barre latérale', ''],
    ['^Move to Group:\\s*(.+)$', 'Déplacer vers le groupe : $1', ''],
    ['^All changes since (.+)$', 'Toutes les modifications depuis $1', ''],
    ['^(\\d+) tasks? running$', { parts: [{ group: 1 }, ' ', { when: { equals: [{ group: 1 }, '1'] }, yes: 'tâche en cours', no: 'tâches en cours' }] }, ''],
    ['^(\\d+) pinned conversations?$', { parts: [{ group: 1 }, ' ', { when: { equals: [{ group: 1 }, '1'] }, yes: 'conversation épinglée', no: 'conversations épinglées' }] }, ''],
    ['^Version (\\d[\\w.-]*)$', 'Version $1', ''],
    ['^last seen (\\d+\\s*[smhd])\\s+ago$', { parts: ['vu il y a ', { duration: { group: 1 }, compact: false }] }, ''],
    ['^You can upgrade to an? higher (.+?) plan to receive the highest rate limits\\.$', 'Vous pouvez passer à un forfait $1 supérieur pour bénéficier des limites les plus élevées.', ''],
    ['^to use Gemini models at API pricing for chats in (.+?)\\.$', 'pour utiliser les modèles Gemini au tarif API dans les discussions $1.', '']
  ],
  ja: [
    ['^Select Sidebar Item (\\d+)$', 'サイドバー項目 $1 を選択', ''],
    ['^Move to Group:\\s*(.+)$', 'グループへ移動：$1', ''],
    ['^All changes since (.+)$', '$1 以降のすべての変更', ''],
    ['^(\\d+) tasks? running$', '$1 件のタスクが実行中', ''],
    ['^(\\d+) pinned conversations?$', 'ピン留めされた会話 $1 件', ''],
    ['^Version (\\d[\\w.-]*)$', 'バージョン $1', ''],
    ['^last seen (\\d+\\s*[smhd])\\s+ago$', { parts: [{ duration: { group: 1 }, compact: false }, '前にアクティブ'] }, ''],
    ['^You can upgrade to an? higher (.+?) plan to receive the highest rate limits\\.$', '上位の $1 プランにアップグレードすると、最高レベルのレート制限を利用できます。', ''],
    ['^to use Gemini models at API pricing for chats in (.+?)\\.$', 'を追加して、$1 のチャットで Gemini モデルを API 料金で利用します。', '']
  ],
  ko: [
    ['^Select Sidebar Item (\\d+)$', '사이드바 항목 $1 선택', ''],
    ['^Move to Group:\\s*(.+)$', '그룹으로 이동: $1', ''],
    ['^All changes since (.+)$', '$1 이후의 모든 변경 사항', ''],
    ['^(\\d+) tasks? running$', '작업 $1개 실행 중', ''],
    ['^(\\d+) pinned conversations?$', '고정된 대화 $1개', ''],
    ['^Version (\\d[\\w.-]*)$', '버전 $1', ''],
    ['^last seen (\\d+\\s*[smhd])\\s+ago$', { parts: [{ duration: { group: 1 }, compact: false }, ' 전 활동'] }, ''],
    ['^You can upgrade to an? higher (.+?) plan to receive the highest rate limits\\.$', '더 높은 $1 요금제로 업그레이드하여 최고 수준의 사용량 한도를 받을 수 있습니다.', ''],
    ['^to use Gemini models at API pricing for chats in (.+?)\\.$', '를 추가하여 $1 채팅에서 API 요금으로 Gemini 모델을 사용하세요.', '']
  ],
  de: [
    ['^Select Sidebar Item (\\d+)$', 'Seitenleisteneintrag $1 auswählen', ''],
    ['^Move to Group:\\s*(.+)$', 'In Gruppe verschieben: $1', ''],
    ['^All changes since (.+)$', 'Alle Änderungen seit $1', ''],
    ['^(\\d+) tasks? running$', { parts: [{ group: 1 }, ' ', { when: { equals: [{ group: 1 }, '1'] }, yes: 'Aufgabe', no: 'Aufgaben' }, ' aktiv'] }, ''],
    ['^(\\d+) pinned conversations?$', { parts: [{ group: 1 }, ' ', { when: { equals: [{ group: 1 }, '1'] }, yes: 'angeheftete Unterhaltung', no: 'angeheftete Unterhaltungen' }] }, ''],
    ['^Version (\\d[\\w.-]*)$', 'Version $1', ''],
    ['^last seen (\\d+\\s*[smhd])\\s+ago$', { parts: ['vor ', { duration: { group: 1 }, compact: false }, ' gesehen'] }, ''],
    ['^You can upgrade to an? higher (.+?) plan to receive the highest rate limits\\.$', 'Du kannst auf einen höheren $1-Tarif upgraden, um die höchsten Nutzungslimits zu erhalten.', ''],
    ['^to use Gemini models at API pricing for chats in (.+?)\\.$', 'um Gemini-Modelle zu API-Preisen in $1-Chats zu nutzen.', '']
  ],
  es: [
    ['^Select Sidebar Item (\\d+)$', 'Seleccionar elemento $1 de la barra lateral', ''],
    ['^Move to Group:\\s*(.+)$', 'Mover a grupo: $1', ''],
    ['^All changes since (.+)$', 'Todos los cambios desde $1', ''],
    ['^(\\d+) tasks? running$', { parts: [{ group: 1 }, ' ', { when: { equals: [{ group: 1 }, '1'] }, yes: 'tarea en ejecución', no: 'tareas en ejecución' }] }, ''],
    ['^(\\d+) pinned conversations?$', { parts: [{ group: 1 }, ' ', { when: { equals: [{ group: 1 }, '1'] }, yes: 'conversación fijada', no: 'conversaciones fijadas' }] }, ''],
    ['^Version (\\d[\\w.-]*)$', 'Versión $1', ''],
    ['^last seen (\\d+\\s*[smhd])\\s+ago$', { parts: ['visto hace ', { duration: { group: 1 }, compact: false }] }, ''],
    ['^You can upgrade to an? higher (.+?) plan to receive the highest rate limits\\.$', 'Puedes mejorar a un plan $1 superior para recibir los límites más altos.', ''],
    ['^to use Gemini models at API pricing for chats in (.+?)\\.$', 'para usar modelos Gemini a precio de API en los chats de $1.', '']
  ],
  ru: [
    ['^Select Sidebar Item (\\d+)$', 'Выбрать пункт $1 боковой панели', ''],
    ['^Move to Group:\\s*(.+)$', 'Переместить в группу: $1', ''],
    ['^All changes since (.+)$', 'Все изменения с $1', ''],
    ['^(\\d+) tasks? running$', { parts: ['Активно ', { group: 1 }, ' ', { plural: { group: 1 }, one: 'задача', few: 'задачи', many: 'задач' }] }, ''],
    ['^(\\d+) pinned conversations?$', { parts: [{ group: 1 }, ' ', { plural: { group: 1 }, one: 'закреплённый диалог', few: 'закреплённых диалога', many: 'закреплённых диалогов' }] }, ''],
    ['^Version (\\d[\\w.-]*)$', 'Версия $1', ''],
    ['^last seen (\\d+\\s*[smhd])\\s+ago$', { parts: ['активен ', { duration: { group: 1 }, compact: false }, ' назад'] }, ''],
    ['^You can upgrade to an? higher (.+?) plan to receive the highest rate limits\\.$', 'Вы можете перейти на более высокий тариф $1, чтобы получить максимальные лимиты.', ''],
    ['^to use Gemini models at API pricing for chats in (.+?)\\.$', 'чтобы использовать модели Gemini по тарифам API в чатах $1.', '']
  ],
  vi: [
    ['^Select Sidebar Item (\\d+)$', 'Chọn mục $1 trên thanh bên', ''],
    ['^Move to Group:\\s*(.+)$', 'Chuyển đến nhóm: $1', ''],
    ['^All changes since (.+)$', 'Mọi thay đổi kể từ $1', ''],
    ['^(\\d+) tasks? running$', '$1 tác vụ đang chạy', ''],
    ['^(\\d+) pinned conversations?$', '$1 hội thoại đã ghim', ''],
    ['^Version (\\d[\\w.-]*)$', 'Phiên bản $1', ''],
    ['^last seen (\\d+\\s*[smhd])\\s+ago$', { parts: ['hoạt động ', { duration: { group: 1 }, compact: false }, ' trước'] }, ''],
    ['^You can upgrade to an? higher (.+?) plan to receive the highest rate limits\\.$', 'Bạn có thể nâng cấp lên gói $1 cao hơn để nhận hạn mức cao nhất.', ''],
    ['^to use Gemini models at API pricing for chats in (.+?)\\.$', 'để dùng các mô hình Gemini theo giá API cho hội thoại trong $1.', '']
  ],
  'pt-BR': [
    ['^Select Sidebar Item (\\d+)$', 'Selecionar item $1 da barra lateral', ''],
    ['^Move to Group:\\s*(.+)$', 'Mover para o grupo: $1', ''],
    ['^All changes since (.+)$', 'Todas as alterações desde $1', ''],
    ['^(\\d+) tasks? running$', { parts: [{ group: 1 }, ' ', { when: { equals: [{ group: 1 }, '1'] }, yes: 'tarefa em execução', no: 'tarefas em execução' }] }, ''],
    ['^(\\d+) pinned conversations?$', { parts: [{ group: 1 }, ' ', { when: { equals: [{ group: 1 }, '1'] }, yes: 'conversa fixada', no: 'conversas fixadas' }] }, ''],
    ['^Version (\\d[\\w.-]*)$', 'Versão $1', ''],
    ['^last seen (\\d+\\s*[smhd])\\s+ago$', { parts: ['visto há ', { duration: { group: 1 }, compact: false }] }, ''],
    ['^You can upgrade to an? higher (.+?) plan to receive the highest rate limits\\.$', 'Você pode fazer upgrade para um plano $1 superior para receber os maiores limites.', ''],
    ['^to use Gemini models at API pricing for chats in (.+?)\\.$', 'para usar modelos Gemini com preço de API em conversas no $1.', '']
  ],
  tr: [
    ['^Select Sidebar Item (\\d+)$', 'Kenar çubuğu öğesi $1 seç', ''],
    ['^Move to Group:\\s*(.+)$', 'Gruba taşı: $1', ''],
    ['^All changes since (.+)$', '$1 sonrasındaki tüm değişiklikler', ''],
    ['^(\\d+) tasks? running$', '$1 görev çalışıyor', ''],
    ['^(\\d+) pinned conversations?$', '$1 sabitlenmiş sohbet', ''],
    ['^Version (\\d[\\w.-]*)$', 'Sürüm $1', ''],
    ['^last seen (\\d+\\s*[smhd])\\s+ago$', { parts: [{ duration: { group: 1 }, compact: false }, ' önce görüldü'] }, ''],
    ['^You can upgrade to an? higher (.+?) plan to receive the highest rate limits\\.$', 'En yüksek kullanım limitleri için daha üst bir $1 planına yükseltebilirsiniz.', ''],
    ['^to use Gemini models at API pricing for chats in (.+?)\\.$', 'ekleyerek $1 sohbetlerinde Gemini modellerini API fiyatlandırmasıyla kullanın.', '']
  ],
  th: [
    ['^Select Sidebar Item (\\d+)$', 'เลือกรายการแถบด้านข้างลำดับที่ $1', ''],
    ['^Move to Group:\\s*(.+)$', 'ย้ายไปยังกลุ่ม: $1', ''],
    ['^All changes since (.+)$', 'การเปลี่ยนแปลงทั้งหมดตั้งแต่ $1', ''],
    ['^(\\d+) tasks? running$', 'กำลังทำงาน $1 งาน', ''],
    ['^(\\d+) pinned conversations?$', 'บทสนทนาที่ปักหมุด $1 รายการ', ''],
    ['^Version (\\d[\\w.-]*)$', 'เวอร์ชัน $1', ''],
    ['^last seen (\\d+\\s*[smhd])\\s+ago$', { parts: ['เห็นเมื่อ ', { duration: { group: 1 }, compact: false }, 'ที่แล้ว'] }, ''],
    ['^You can upgrade to an? higher (.+?) plan to receive the highest rate limits\\.$', 'คุณสามารถอัปเกรดเป็นแพ็กเกจ $1 ระดับสูงขึ้นเพื่อรับขีดจำกัดสูงสุด', ''],
    ['^to use Gemini models at API pricing for chats in (.+?)\\.$', 'เพื่อใช้โมเดล Gemini ในราคา API สำหรับแชทใน $1', '']
  ]
};

const recentNativeEntriesByLang = Object.fromEntries(
  recentNativeLangOrder.map((lang, idx) => [
    lang,
    Object.fromEntries(recentNativeRows.map(row => [row[0], row[idx + 1]]))
  ])
);



const copyConversationPathTranslations = {
  'fr': 'Copier le chemin de la conversation',
  'ja': '会話のパスをコピー',
  'ko': '대화 경로 복사',
  'de': 'Unterhaltungspfad kopieren',
  'es': 'Copiar ruta de la conversación',
  'ru': 'Копировать путь к диалогу',
  'vi': 'Sao chép đường dẫn cuộc trò chuyện',
  'pt-BR': 'Copiar caminho da conversa',
  'tr': 'Sohbet yolunu kopyala',
  'th': 'คัดลอกเส้นทางการสนทนา',
};

const composerExtWorkerLanguages = ['fr', 'ja', 'ko', 'de', 'es', 'ru', 'vi', 'pt-BR', 'tr', 'th'];
const composerExtWorkerMessages = [
  [
    'External subagent waiting for reply',
    'Sous-agent externe en attente de réponse',
    '外部サブエージェントが返信待ち',
    '외부 하위 에이전트가 응답 대기 중',
    'Externer Sub-Agent wartet auf Antwort',
    'Subagente externo esperando respuesta',
    'Внешний субагент ожидает ответа',
    'Tác nhân phụ bên ngoài đang chờ phản hồi',
    'Subagente externo aguardando resposta',
    'Harici alt ajan yanıt bekliyor',
    'ตัวแทนย่อยภายนอกกำลังรอการตอบกลับ'
  ],
  [
    'subagent running',
    'sous-agent en cours',
    'サブエージェント実行中',
    '서브에이전트 실행 중',
    'Sub-Agent läuft',
    'subagente en ejecución',
    'субагент выполняется',
    'tác nhân phụ đang chạy',
    'subagente em execução',
    'alt ajan çalışıyor',
    'ซับเอเจนต์กำลังทำงาน'
  ],
  [
    'subagent waiting for reply',
    'sous-agent en attente de réponse',
    'サブエージェント返信待ち',
    '서브에이전트 응답 대기 중',
    'Sub-Agent wartet auf Antwort',
    'subagente esperando respuesta',
    'субагент ожидает ответа',
    'tác nhân phụ đang chờ phản hồi',
    'subagente aguardando resposta',
    'alt ajan yanıt bekliyor',
    'ซับเอเจนต์กำลังรอการตอบกลับ'
  ],
  [
    'External subagent running',
    'Sous-agent externe en cours',
    '外部サブエージェント実行中',
    '외부 서브에이전트 실행 중',
    'Externer Sub-Agent läuft',
    'Subagente externo en ejecución',
    'Внешний субагент выполняется',
    'Tác nhân phụ bên ngoài đang chạy',
    'Subagente externo em execução',
    'Harici alt ajan çalışıyor',
    'ซับเอเจนต์ภายนอกกำลังทำงาน'
  ],
  [
    '{n} external subagents running',
    '{n} sous-agents externes en cours',
    '{n} 件の外部サブエージェントが実行中',
    '외부 서브에이전트 {n}개 실행 중',
    '{n} externe Sub-Agenten laufen',
    '{n} subagentes externos en ejecución',
    '{n} внешних субагентов выполняются',
    '{n} tác nhân phụ bên ngoài đang chạy',
    '{n} subagentes externos em execução',
    '{n} harici alt ajan çalışıyor',
    'ซับเอเจนต์ภายนอก {n} รายการกำลังทำงาน'
  ],
  [
    '{n} external subagents waiting for reply',
    '{n} sous-agents externes en attente de réponse',
    '{n} 件の外部サブエージェントが返信待ち',
    '외부 서브에이전트 {n}개 응답 대기 중',
    '{n} externe Sub-Agenten warten auf Antwort',
    '{n} subagentes externos esperando respuesta',
    '{n} внешних субагентов ожидают ответа',
    '{n} tác nhân phụ bên ngoài đang chờ phản hồi',
    '{n} subagentes externos aguardando resposta',
    '{n} harici alt ajan yanıt bekliyor',
    'ซับเอเจนต์ภายนอก {n} รายการกำลังรอการตอบกลับ'
  ],
  [
    '{n} active',
    '{n} actifs',
    '計 {n} 件',
    '총 {n}개',
    '{n} aktiv',
    '{n} activos',
    'всего {n}',
    '{n} đang hoạt động',
    '{n} ativos',
    '{n} etkin',
    'ทำงานอยู่ {n}'
  ],
  [
    'Click to view live subagent output',
    'Cliquer pour voir la sortie en direct du sous-agent',
    'クリックしてサブエージェントのリアルタイム出力を表示',
    '클릭하여 서브에이전트 실시간 출력 보기',
    'Klicken, um die Live-Ausgabe des Sub-Agenten anzuzeigen',
    'Haz clic para ver la salida en vivo del subagente',
    'Нажмите, чтобы открыть вывод субагента в реальном времени',
    'Nhấn để xem đầu ra trực tiếp của tác nhân phụ',
    'Clique para ver a saída ao vivo do subagente',
    'Alt ajanın canlı çıktısını görmek için tıklayın',
    'คลิกเพื่อดูผลลัพธ์แบบเรียลไทม์ของซับเอเจนต์'
  ],
  [
    'Running external subagents',
    'Sous-agents externes en cours',
    '実行中の外部サブエージェント',
    '실행 중인 외부 서브에이전트',
    'Laufende externe Sub-Agenten',
    'Subagentes externos en ejecución',
    'Работающие внешние субагенты',
    'Các tác nhân phụ bên ngoài đang chạy',
    'Subagentes externos em execução',
    'Çalışan harici alt ajanlar',
    'ซับเอเจนต์ภายนอกที่กำลังทำงาน'
  ],
  [
    'Companion mod',
    'Module compagnon',
    'コンパニオン拡張',
    '컴패니언 확장',
    'Begleit-Erweiterung',
    'Extensión complementaria',
    'Сопутствующий модуль',
    'Tiện ích đi kèm',
    'Extensão complementar',
    'Eşlikçi eklenti',
    'ส่วนเสริมคู่หู'
  ],
  [
    'Waiting for reply',
    'En attente de réponse',
    '返信待ち',
    '답장 대기 중',
    'Wartet auf Antwort',
    'Esperando respuesta',
    'Ожидание ответа',
    'Đang chờ trả lời',
    'Aguardando resposta',
    'Yanıt bekleniyor',
    'กำลังรอคำตอบ'
  ]
];
function composerExtWorkerUiEntries(language) {
  const index = composerExtWorkerLanguages.indexOf(language);
  return Object.fromEntries(composerExtWorkerMessages.map(([key, ...values]) => [key, values[index]]));
}

const packs = Object.fromEntries(Object.entries({ fr, ja, ko, de, es, ru, vi, 'pt-BR': ptBR, tr, th }).map(([language, pack]) => [language, {
  ...pack,
  entries: {
    ...pack.entries,
    ...Object.fromEntries(linkMenuMessages.map((key, index) => [key, linkMenuTranslations[language][index]])),
    ...recentNativeEntriesByLang[language],
    ...homeScreenEntries(language)
  },
  patterns: [
    ...accountVerifyPatterns[language],
    ...recentNativePatterns[language],
    ...(Array.isArray(pack.patterns) ? pack.patterns.map(entry => (
      entry[0] === '^Show (\\d+) more$' ? [entry[0], entry[1], 'i'] : entry
    )) : [])
  ],
  uiEntries: {
    ...pack.uiEntries,
    ...safetyMonitorUiEntries(language),
    ...modelRoutingUiEntries(language),
    ...wave3UiEntries(language),
    ...wave4UiEntries(language),
    'Some statistics are unavailable. Install Node.js 22.13 or later on the remote server.': remoteStatsTranslations[language],
    ...Object.fromEntries(predictRefreshMessages.map((key, index) => [key, predictRefreshTranslations[language][index]])),
    ...Object.fromEntries(messageEditMessages.map((key, index) => [key, messageEditTranslations[language][index]])),
    ...Object.fromEntries(editRecoveryRows.map(row => [row[0], row[recentNativeLangOrder.indexOf(language) + 1]])),
    'Pixel Mascots': pixelMascotsTranslations[language],
    ...Object.fromEntries(monitorMessages.map((key, index) => [key, monitorTranslations[language][index]])),
    'Show local Codex quota': codexQuotaTranslations[language][0],
    'Show remaining 5-hour and weekly quota for local Codex in Overview.': codexQuotaTranslations[language][1],
    ...Object.fromEntries(externalWorkerMessages.map((key, index) => [key, externalWorkerTranslations[language][index]])),
    'Above the permission limit in Settings': externalPermissionTranslations[language][0],
    'Invalid workspace permission': externalPermissionTranslations[language][1],
    'Bundled conversation rules': bundledRulesTranslations[language][0],
    'Control the bundled Powertools rules. Restart Antigravity and open a new conversation to apply changes.': bundledRulesTranslations[language][1],
    ...Object.fromEntries(accountSwitchMessages.map((key, index) => [key, accountSwitchTranslations[language][index]])),
    ...Object.fromEntries(accountVerifyMessages.map((key, index) => [key, accountVerifyTranslations[language][index]])),
    ...Object.fromEntries(streamStallMessages.map((key, index) => [key, streamStallTranslations[language][index]])),
    ...Object.fromEntries(convContextMenuMessages.map((key, index) => [key, convContextMenuTranslations[language][index]])),
    'Copy conversation path': copyConversationPathTranslations[language],
    ...composerExtWorkerUiEntries(language)
  }
}]));

export function matchLocale(raw) {
  const tag = String(raw || '').split(/[.@]/)[0].trim().replaceAll('_', '-').toLowerCase();
  if (/^zh(?:-|$)/.test(tag)) return /^zh-(?:hant|tw|hk|mo)(?:-|$)/.test(tag) ? 'zh-TW' : 'zh-CN';
  const language = tag.split('-')[0];
  if (language === 'pt') return 'pt-BR';
  return SUPPORTED_LANGUAGES.includes(language) ? language : 'en';
}

export function getLocalePack(language) {
  return Object.hasOwn(packs, language) ? packs[language] : null;
}

export { getWebdavMessages } from './webdav.mjs';
