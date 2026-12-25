
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const commonPasswords = [
  "password",
  "passw0rd",
  "123456",
  "12345678",
  "123123",
  "654321",
  "111111",
  "000000",
  "qwerty",
  "qwertyuiop",
  "letmein",
  "admin",
  "welcome",
  "iloveyou",
  "monkey",
  "dragon",
  "abc123",
  "sunshine",
  "princess",
  "login",
  "master",
  "hello",
  "freedom",
  "shadow",
  "superman",
  "batman",
  "secret",
];

function isCommonPassword(password) {
  const leetMap = {
    0: "o",
    1: "i",
    3: "e",
    4: "a",
    5: "s",
    7: "t",
    "@": "a",
    $: "s",
    "!": "i",
  };

  const lower = password.toLowerCase();

  const plain = lower
    .replace(/[013457@$!]/g, (character) => leetMap[character])
    .replace(/[^a-z]/g, "");

  return commonPasswords.some(
    (word) =>
      word.length >= password.length * 0.5 &&
      (lower.includes(word) || (plain && plain.includes(word)))
  );
}

function validateEmail(email) {
  return (
    typeof email === "string" &&
    email.length <= 254 &&
    emailPattern.test(email)
  );
}

function validatePassword(password) {
  if (typeof password !== "string") {
    return {
      valid: false,
      message: "Password is required.",
    };
  }

  if (password.length < 8) {
    return {
      valid: false,
      message: "Password must contain at least 8 characters.",
    };
  }

  if (Buffer.byteLength(password, "utf8") > 72) {
    return {
      valid: false,
      message:
        "Password is too long. Maximum size is 72 UTF-8 bytes.",
    };
  }

  if (isCommonPassword(password)) {
    return {
      valid: false,
      message: "Please choose a less common password.",
    };
  }

  return {
    valid: true,
    message: null,
  };
}

module.exports = {
  emailPattern,
  validateEmail,
  validatePassword,
  isCommonPassword,
};
