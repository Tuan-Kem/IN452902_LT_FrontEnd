// Form tạo tài khoản thành viên: kiểm dữ liệu ở trình duyệt, gửi POST /api/auth/register,
// rồi hiện kết quả. Lỗi của trình duyệt và lỗi server (400, 409) hiện cùng một chỗ: dưới từng ô.
import { clearDraft, restoreDraft, saveDraft } from './register-draft.js';
import { el } from './render.js';
// TODO(ch3-T6): import { ApiError, registerMember } from './api.js';
import { ApiError, registerMember } from './api.js';
const form = document.querySelector('#register-form');
const alertBox = document.querySelector('#form-alert');
const submitButton = form.querySelector('button[type="submit"]');

const STUDENT_ID_PATTERN = /^\d{10}$/; // id sinh viên gồm đúng 10 chữ số
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/; // email đơn giản: có @ và ít nhất một dấu chấm sau @
const MIN_PASSWORD_LENGTH = 8; // mật khẩu tối thiểu 8 ký tự
/** FormData đọc mọi ô theo thuộc tính name — không cần querySelector từng ô */
function readForm() { // đọc dữ liệu từ form, trả về object { studentId, name, email, password, passwordConfirm, agree }
  // TODO(ch3-T6): const data = new FormData(form); trả về object
  const data = new FormData(form); // FormData đọc mọi ô theo thuộc tính name
  // { studentId, name, email (đã trim), password, passwordConfirm, agree: data.has('agree') }
  return { // trả về object { studentId, name, email, password, passwordConfirm, agree }
    studentId: data.get('studentId'), // đọc giá trị của ô input name="studentId"
    name: data.get('name'),
    email: data.get('email').trim(),
    password: data.get('password'),
    passwordConfirm: data.get('passwordConfirm'),
    agree: data.has('agree')
  };
}

/**
 * Kiểm dữ liệu trước khi gửi. Trả về lỗi theo đúng dạng `errors` server gửi về
 * ({ email: ['…'] }) để dùng chung hàm showFieldErrors. Object rỗng = hợp lệ.
 */
function validate(values) {
  // TODO(ch3-T6): kiểm từng trường, thêm lỗi tiếng Việt:
  //   studentId đúng 10 chữ số (/^\d{10}$/), name ≥ 2 ký tự, email đúng dạng,
  //   password ≥ 8 ký tự, passwordConfirm === password, agree === true
  const errors = {};
  if (!STUDENT_ID_PATTERN.test(values.studentId)) errors.studentId = ['Mã số sinh viên gồm đúng 10 chữ số.'];
  if (values.name.length < 2) errors.name = ['Họ và tên cần ít nhất 2 ký tự.'];
  if (!EMAIL_PATTERN.test(values.email)) errors.email = ['Email chưa đúng dạng, ví dụ: user@example.com'];
  if (values.password.length < MIN_PASSWORD_LENGTH) errors.password = [`Mật khẩu cần ít nhất ${MIN_PASSWORD_LENGTH} ký tự.`];
  if (values.password !== values.passwordConfirm) errors.passwordConfirm = ['Mật khẩu xác nhận không khớp.'];
  if (!values.agree) errors.agree = ['Bạn cần đồng ý với điều khoản sử dụng.'];
  return errors;
}

// ---- Hiện thông báo ----

function clearMessages() {
  alertBox.replaceChildren();
  for (const box of form.querySelectorAll('[data-error-for]')) box.textContent = '';
  for (const input of form.querySelectorAll('[aria-invalid]')) input.removeAttribute('aria-invalid');
} 

function showFieldErrors(errors) {
  // TODO(ch3-T6): với mỗi [tên trường, mảng thông báo] trong errors:
  //   - ghi thông báo vào <small data-error-for="{tên trường}">
  //   - đặt aria-invalid="true" cho ô form.elements[tên trường]
  // rồi focus ô lỗi đầu tiên.
  for (const [fieldName, messages] of Object.entries(errors)) {
    const box = form.querySelector(`[data-error-for="${fieldName}"]`);
    if (box) box.textContent = messages.join(' ');
    form.elements[fieldName]?.setAttribute('aria-invalid', 'true');
  }
  form.querySelector('[aria-invalid="true"]')?.focus();
}

function showAlert(kind, message) { // kind = 'error' | 'success'
  const role = kind === 'error' ? 'alert' : 'status';
  alertBox.replaceChildren(el('p', { className: `alert alert--${kind}`, text: message, attrs: { role } }));
}

function setSubmitting(isSubmitting) {
  // Khoá nút khi đang gửi: bấm hai lần sẽ gửi hai request
  submitButton.disabled = isSubmitting;
  submitButton.textContent = isSubmitting ? 'Đang gửi…' : 'Tạo tài khoản';
}

// ---- Gửi form ----
function showRegisterError(error) {
  if (error instanceof ApiError && error.status === 409) {
    showFieldErrors({ email: [error.message] });
    showAlert('error', 'Email này đã có tài khoản. Hãy dùng email khác.');
  } else if (error instanceof ApiError && error.status === 400) {
    showFieldErrors(error.fieldErrors);
    showAlert('error', 'Thông tin chưa hợp lệ — xem lỗi ngay dưới từng ô.');
  } else {
    showAlert('error', error.message);
  }
}

async function handleSubmit(event) {
  event.preventDefault(); // không để trình duyệt tự gửi form và tải lại trang
  clearMessages();

  const values = readForm(); // đọc dữ liệu từ form
  const errors = validate(values); // kiểm dữ liệu trước khi gửi
  if (Object.keys(errors).length > 0) {
    showFieldErrors(errors);
    return;
  }

  // TODO(ch3-T6): gửi form
  // 1. setSubmitting(true)
  // 2. const member = await registerMember(values) → form.reset() + showAlert('success', 'Đã tạo tài khoản cho {name} ({email})…')
  // 3. catch: ApiError 409 → lỗi dưới ô email + showAlert('error', …);
  //           ApiError 400 → showFieldErrors(error.fieldErrors); lỗi khác → showAlert('error', error.message)
  // 4. finally: setSubmitting(false)
  setSubmitting(true);
  try {
    const member = await registerMember(values);
    form.reset();
    showAlert('success', `Đã tạo tài khoản cho ${member.name} (${member.email}). Chào mừng bạn đến với EduHub!`);
  } catch (error) {
    showRegisterError(error);
  } finally {
    setSubmitting(false);
  }
}

form.addEventListener('submit', handleSubmit); // bấm nút submit hoặc Enter trong form
form.addEventListener('reset', () => { 
  clearMessages(); // bấm nút reset → xoá thông báo lỗi
  clearDraft(); // xoá nháp khỏi localStorage
});

// (Challenge ch3-T7) nháp tự lưu mỗi lần gõ, tự điền lại khi mở trang
form.addEventListener('input', () => saveDraft(form));
restoreDraft(form);
