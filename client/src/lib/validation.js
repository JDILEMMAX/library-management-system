const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export const PASSWORD_MIN = 8
export const PASSWORD_MAX = 72
export const NAME_MAX = 100

function checkEmail(email) {
  const value = email.trim()
  if (!value) return 'Enter your email address'
  if (value.length > 254 || !EMAIL_PATTERN.test(value)) return 'Enter a valid email address'
  return undefined
}

// Mirrors the API rules so most mistakes are caught before a request is sent
export function validateLogin({ email, password }) {
  const errors = {}
  const emailError = checkEmail(email)
  if (emailError) errors.email = emailError
  if (!password) errors.password = 'Enter your password'
  return errors
}

export function validateRegister({ name, email, password }) {
  const errors = {}
  if (!name.trim()) errors.name = 'Enter your name'
  else if (name.trim().length > NAME_MAX) errors.name = `Keep your name under ${NAME_MAX} characters`

  const emailError = checkEmail(email)
  if (emailError) errors.email = emailError

  if (!password) errors.password = 'Choose a password'
  else if (password.length < PASSWORD_MIN) {
    errors.password = `Use at least ${PASSWORD_MIN} characters`
  } else if (password.length > PASSWORD_MAX) {
    errors.password = `Use at most ${PASSWORD_MAX} characters`
  }
  return errors
}

// Score from 0 to 4 for the strength meter: length, mixed case, a digit and a symbol
export function passwordStrength(password) {
  if (!password) return { score: 0, label: '' }
  let score = 0
  if (password.length >= PASSWORD_MIN) score += 1
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score += 1
  if (/\d/.test(password)) score += 1
  if (/[^A-Za-z0-9]/.test(password)) score += 1
  if (password.length < PASSWORD_MIN) score = Math.min(score, 1)
  return { score, label: ['Too weak', 'Weak', 'Fair', 'Good', 'Strong'][score] }
}
