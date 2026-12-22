"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

const LABELS = ["Start typing", "Weak", "Fair", "Good", "Strong"];
const COLORS = [null, "#EF6262", "#F59E0B", "#FF9B46", "#5FCF96"];
const MOODS = ["mood-empty", "mood-weak", "mood-fair", "mood-good", "mood-strong"];

const MOUTHS = [
  { curve: 3, open: 1 },
  { curve: -6, open: 1 },
  { curve: 0, open: 1 },
  { curve: 6, open: 1 },
  { curve: 11, open: 0.1 },
];

const COMMON_PASSWORDS = [
  "password", "passw0rd", "123456", "12345678", "123123", "654321", "111111",
  "000000", "qwerty", "qwertyuiop", "asdf", "zxcv", "1q2w3e", "letmein", "admin",
  "welcome", "iloveyou", "monkey", "dragon", "abc123", "football", "baseball",
  "sunshine", "princess", "login", "master", "hello", "freedom", "whatever",
  "trustno1", "shadow", "superman", "batman", "secret",
];

const LEET_MAP = {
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

const PASSWORD_RULES = [
  { key: "length", label: "8+ characters" },
  { key: "lower", label: "Lowercase letter" },
  { key: "upper", label: "Uppercase letter" },
  { key: "number", label: "Number" },
  { key: "symbol", label: "Symbol (!@#$)" },
  { key: "common", label: "No common pattern" },
];

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function isCommonPassword(value) {
  const lower = value.toLowerCase();
  const plain = lower
    .replace(/[013457@$!]/g, (character) => LEET_MAP[character])
    .replace(/[^a-z]/g, "");

  return COMMON_PASSWORDS.some(
    (word) =>
      word.length >= value.length * 0.5 &&
      (lower.includes(word) || (plain && plain.includes(word)))
  );
}

function hasSequence(value) {
  for (let index = 0; index < value.length - 2; index += 1) {
    const first = value.charCodeAt(index);
    const second = value.charCodeAt(index + 1);
    const third = value.charCodeAt(index + 2);

    if (
      (second - first === 1 && third - second === 1) ||
      (first - second === 1 && second - third === 1)
    ) {
      return true;
    }
  }

  return false;
}

// This is only a rough illustration, not a real-world cracking-time guarantee.
function estimateCrackTime(entropy) {
  const seconds = Math.pow(2, entropy - 1) / 1e10;

  if (seconds < 1) return "instantly";
  if (seconds >= 3153600000) return "centuries";

  const units = [
    ["year", 31536000],
    ["month", 2592000],
    ["day", 86400],
    ["hour", 3600],
    ["minute", 60],
    ["second", 1],
  ];

  for (const [name, size] of units) {
    if (seconds >= size) {
      const amount = Math.round(seconds / size);
      return `${amount} ${name}${amount > 1 ? "s" : ""}`;
    }
  }

  return "unknown";
}

function analysePassword(value) {
  const rules = {
    length: value.length >= 8,
    lower: /[a-z]/.test(value),
    upper: /[A-Z]/.test(value),
    number: /\d/.test(value),
    symbol: /[^A-Za-z0-9]/.test(value),
    common: value.length > 0 && !isCommonPassword(value),
  };

  if (!value) {
    return { rules, score: 0, percent: 0, crack: "" };
  }

  const pool =
    (rules.lower ? 26 : 0) +
    (rules.upper ? 26 : 0) +
    (rules.number ? 10 : 0) +
    (rules.symbol ? 33 : 0);

  let entropy = value.length * Math.log2(Math.max(pool, 1));

  if (/(.)\1{2,}/.test(value)) entropy *= 0.6;
  if (hasSequence(value)) entropy *= 0.65;
  if (!rules.common) entropy = Math.min(entropy, 18);

  let score = entropy < 28 ? 1 : entropy < 45 ? 2 : entropy < 65 ? 3 : 4;
  let percent = Math.max(8, Math.min(100, (entropy / 80) * 100));

  if (!rules.length) {
    score = Math.min(score, 2);
    percent = Math.min(percent, 50);
  }

  if (!rules.common) score = 1;

  return {
    rules,
    score,
    percent,
    crack: estimateCrackTime(entropy),
  };
}

function getSecureRandomInt(max) {
  if (!Number.isInteger(max) || max < 1 || max > 256) {
    throw new Error("Random range must be between 1 and 256.");
  }

  // Rejection sampling avoids modulo bias.
  const limit = Math.floor(256 / max) * max;
  const bytes = new Uint8Array(1);

  do {
    window.crypto.getRandomValues(bytes);
  } while (bytes[0] >= limit);

  return bytes[0] % max;
}

function createStrongPassword(length = 16) {
  const characterSets = [
    "abcdefghijkmnpqrstuvwxyz",
    "ABCDEFGHJKLMNPQRSTUVWXYZ",
    "23456789",
    "!@#$%^&*?-_+=",
  ];

  const allCharacters = characterSets.join("");
  const characters = characterSets.map(
    (set) => set[getSecureRandomInt(set.length)]
  );

  while (characters.length < length) {
    characters.push(allCharacters[getSecureRandomInt(allCharacters.length)]);
  }

  for (let index = characters.length - 1; index > 0; index -= 1) {
    const swapIndex = getSecureRandomInt(index + 1);
    [characters[index], characters[swapIndex]] = [
      characters[swapIndex],
      characters[index],
    ];
  }

  return characters.join("");
}

export default function LoginPage() {
  const [mode, setMode] = useState("signup");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [focusedField, setFocusedField] = useState(null);
  const [capsOn, setCapsOn] = useState(false);
  const [isPeeking, setIsPeeking] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [speech, setSpeech] = useState(
    "Hi, I'm Mochi! Let's make a strong password."
  );
  const [toastMessage, setToastMessage] = useState("");
  const [toastVisible, setToastVisible] = useState(false);

  const passwordRef = useRef(null);
  const buddyRef = useRef(null);
  const activeInputRef = useRef(null);
  const pulseRef = useRef(() => { });
  const caretTrackerRef = useRef(() => { });
  const typingIntervalRef = useRef(null);
  const toastTimerRef = useRef(null);
  const submitTimersRef = useRef([]);

  const passwordAnalysis = useMemo(
    () => analysePassword(password),
    [password]
  );

  const passwordAnalysisRef = useRef(passwordAnalysis);
  passwordAnalysisRef.current = passwordAnalysis;

  const emailIsValid = EMAIL_PATTERN.test(email.trim());
  const signupPasswordIsValid = passwordAnalysis.score >= 3;

  const passwordFieldIsValid =
    mode === "signup" ? signupPasswordIsValid : password.length > 0;

  const submitDisabled =
    isSubmitting ||
    !emailIsValid ||
    (mode === "signup" ? !signupPasswordIsValid : password.length === 0);

  const showToast = useCallback((message) => {
    setToastMessage(message);
    setToastVisible(true);

    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }

    toastTimerRef.current = window.setTimeout(() => {
      setToastVisible(false);
    }, 2800);
  }, []);

  // Original pupil tracking, smooth mouth movement, random blinking and ear twitches.
  useEffect(() => {
    const buddy = buddyRef.current;
    if (!buddy) return undefined;

    const eyes = Array.from(buddy.querySelectorAll(".eye")).map((eye) => ({
      white: eye.querySelector(".white"),
      pupil: eye.querySelector(".pupil"),
      x: 0,
      y: 0,
      tx: 0,
      ty: 0,
    }));

    const mouth = buddy.querySelector("#mouth");
    const canvas = document.createElement("canvas");
    const measure = canvas.getContext("2d");
    const pulseTimers = {};
    const face = { curve: 3, open: 1 };

    let frameId = 0;
    let caretFrameId = 0;
    let blinkTimer = 0;
    let twitchTimer = 0;
    let active = true;

    const lookAt = (pageX, pageY) => {
      eyes.forEach((eye) => {
        if (!eye.white) return;

        const rect = eye.white.getBoundingClientRect();
        const dx = pageX - (rect.left + rect.width / 2);
        const dy = pageY - (rect.top + rect.height / 2);
        const distance = Math.hypot(dx, dy) || 1;
        const reach = 4 * Math.min(1, distance / (rect.width * 4));

        eye.tx = (dx / distance) * reach;
        eye.ty = (dy / distance) * reach;
      });
    };

    const trackCaret = () => {
      const input = activeInputRef.current;
      if (!input || !measure) return;

      const computed = window.getComputedStyle(input);
      measure.font = `${computed.fontWeight} ${computed.fontSize} ${computed.fontFamily}`;

      let textBeforeCaret = input.value.slice(
        0,
        input.selectionEnd ?? input.value.length
      );

      if (input.type === "password") {
        textBeforeCaret = "•".repeat(textBeforeCaret.length);
      }

      const rect = input.getBoundingClientRect();
      const textWidth =
        measure.measureText(textBeforeCaret).width - input.scrollLeft;
      const x = rect.left + Math.max(0, Math.min(textWidth, rect.width));

      lookAt(x, rect.top + rect.height / 2);
    };

    const scheduleCaretTracking = () => {
      if (caretFrameId) {
        window.cancelAnimationFrame(caretFrameId);
      }

      caretFrameId = window.requestAnimationFrame(trackCaret);
    };

    caretTrackerRef.current = scheduleCaretTracking;

    const pulse = (className, duration) => {
      buddy.classList.remove(className);
      void buddy.getBoundingClientRect();
      buddy.classList.add(className);

      if (pulseTimers[className]) {
        window.clearTimeout(pulseTimers[className]);
      }

      pulseTimers[className] = window.setTimeout(() => {
        buddy.classList.remove(className);
      }, duration);
    };

    pulseRef.current = pulse;

    const tick = () => {
      if (!active) return;

      eyes.forEach((eye) => {
        eye.x += (eye.tx - eye.x) * 0.2;
        eye.y += (eye.ty - eye.y) * 0.2;

        eye.pupil?.setAttribute(
          "transform",
          `translate(${eye.x.toFixed(2)} ${eye.y.toFixed(2)})`
        );
      });

      const goal =
        MOUTHS[passwordAnalysisRef.current.score] || MOUTHS[0];

      face.curve += (goal.curve - face.curve) * 0.15;
      face.open += (goal.open - face.open) * 0.15;

      const top = (152 + face.curve).toFixed(2);
      const bottom = (152 + face.curve * face.open).toFixed(2);

      mouth?.setAttribute(
        "d",
        `M110 152 Q120 ${top} 130 152 Q120 ${bottom} 110 152Z`
      );

      frameId = window.requestAnimationFrame(tick);
    };

    const onPointerMove = (event) => {
      if (!activeInputRef.current) {
        lookAt(event.clientX, event.clientY);
      }
    };

    const blinkLoop = () => {
      blinkTimer = window.setTimeout(() => {
        if (!active) return;
        pulse("blink", 140);
        blinkLoop();
      }, 2200 + Math.random() * 3200);
    };

    const twitchLoop = () => {
      twitchTimer = window.setTimeout(() => {
        if (!active) return;
        pulse(Math.random() < 0.5 ? "twitch" : "twitch-l", 460);
        twitchLoop();
      }, 3500 + Math.random() * 4500);
    };

    document.addEventListener("pointermove", onPointerMove);
    document.addEventListener("selectionchange", scheduleCaretTracking);
    window.addEventListener("resize", scheduleCaretTracking);

    frameId = window.requestAnimationFrame(tick);
    blinkLoop();
    twitchLoop();

    return () => {
      active = false;

      document.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("selectionchange", scheduleCaretTracking);
      window.removeEventListener("resize", scheduleCaretTracking);

      window.cancelAnimationFrame(frameId);
      window.cancelAnimationFrame(caretFrameId);
      window.clearTimeout(blinkTimer);
      window.clearTimeout(twitchTimer);

      Object.values(pulseTimers).forEach((timer) => {
        window.clearTimeout(timer);
      });

      pulseRef.current = () => { };
      caretTrackerRef.current = () => { };
    };
  }, []);

  // Wink and bell jingle when the email first becomes valid.
  const previousEmailValidityRef = useRef(false);

  useEffect(() => {
    if (emailIsValid && !previousEmailValidityRef.current) {
      pulseRef.current("wink", 450);
      pulseRef.current("jingle", 600);
    }

    previousEmailValidityRef.current = emailIsValid;
  }, [emailIsValid]);

  // Celebrate when a sign-up password reaches the strongest level.
  const previousPasswordScoreRef = useRef(0);

  useEffect(() => {
    if (
      mode === "signup" &&
      passwordAnalysis.score === 4 &&
      previousPasswordScoreRef.current < 4
    ) {
      pulseRef.current("happy", 1300);
    }

    previousPasswordScoreRef.current = passwordAnalysis.score;
  }, [mode, passwordAnalysis.score]);

  useEffect(() => {
    return () => {
      if (typingIntervalRef.current) {
        window.clearInterval(typingIntervalRef.current);
      }

      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }

      submitTimersRef.current.forEach((timer) => {
        window.clearTimeout(timer);
      });
    };
  }, []);

  const handleEmailFocus = (event) => {
    activeInputRef.current = event.currentTarget;
    setFocusedField("email");
    caretTrackerRef.current();

    setSpeech(
      email.length
        ? "Let's check that email address."
        : "Nice to meet you! What's your email?"
    );
  };

  const handleEmailChange = (event) => {
    const value = event.target.value;
    const valid = EMAIL_PATTERN.test(value.trim());

    setEmail(value);

    if (!value) {
      setSpeech("Nice to meet you! What's your email?");
    } else if (valid) {
      setSpeech("Purr-fect! That email looks good.");
    } else {
      setSpeech("Hmm... let's check that email address.");
    }

    window.requestAnimationFrame(() => caretTrackerRef.current());
  };

  const handlePasswordFocus = (event) => {
    activeInputRef.current = event.currentTarget;
    setFocusedField("password");

    if (mode === "signup") {
      setSpeech("Now the secret part. Make it strong!");
    } else {
      setSpeech("I'm watching the form. Your password stays yours.");
    }

    caretTrackerRef.current();
  };

  const handlePasswordChange = (event) => {
    const value = event.target.value;
    setPassword(value);

    if (mode === "signin") {
      if (!value) {
        setSpeech("What's your password? I'll keep an eye on the form.");
      } else if (value.length < 8) {
        setSpeech("Got it. Keep typing if that's not the whole password.");
      } else {
        setSpeech("Password received! Ready when you are.");
      }
    } else {
      const result = analysePassword(value);

      const lines = [
        "Now the secret part. Make it strong!",
        result.rules.common
          ? "Way too easy. Even I could guess that!"
          : "Everyone uses that one. Be original!",
        "Getting there! Mix in more variety.",
        "Nice! A little longer makes it great.",
        "Rock solid! Nobody's cracking that.",
      ];

      setSpeech(lines[result.score]);
      pulseRef.current("nod", 260);
    }

    window.requestAnimationFrame(() => caretTrackerRef.current());
  };

  const handleInputBlur = () => {
    activeInputRef.current = null;
    setFocusedField(null);
  };

  const handleCapsLock = (event) => {
    if (typeof event.getModifierState !== "function") return;

    const enabled = event.getModifierState("CapsLock");
    setCapsOn(enabled);

    if (enabled) {
      setSpeech("Psst... Caps Lock is on!");
      pulseRef.current("twitch", 460);
      pulseRef.current("twitch-l", 460);
    }
  };

  const togglePasswordVisibility = () => {
    const nextValue = !showPassword;
    setShowPassword(nextValue);

    window.requestAnimationFrame(() => {
      passwordRef.current?.focus();
      activeInputRef.current = passwordRef.current;
      setFocusedField("password");
      caretTrackerRef.current();

      if (nextValue) {
        setSpeech("I'm not looking, promise!");
      } else {
        setSpeech("Okay, I'm watching again!");
      }
    });
  };

  const handleStageEnter = () => {
    if (showPassword) {
      setIsPeeking(true);
      setSpeech("Okay... just a tiny peek!");
    }
  };

  const handleStageLeave = () => {
    setIsPeeking(false);

    if (mode === "signup" && showPassword) {
      setSpeech("I'm not looking, promise!");
    }
  };

  const handleGeneratePassword = () => {
    if (isGenerating || mode !== "signup") return;

    if (!window.crypto?.getRandomValues) {
      showToast("Secure password generation is unavailable in this browser.");
      return;
    }

    if (typingIntervalRef.current) {
      window.clearInterval(typingIntervalRef.current);
    }

    let generated;

    try {
      generated = createStrongPassword(16);
    } catch {
      showToast("Couldn't generate a password. Please try again.");
      return;
    }

    let position = 0;

    setPassword("");
    setIsGenerating(true);
    setSpeech("Ooh! Let me make you a strong password.");

    passwordRef.current?.focus();
    activeInputRef.current = passwordRef.current;
    setFocusedField("password");

    typingIntervalRef.current = window.setInterval(() => {
      position += 1;
      setPassword(generated.slice(0, position));
      pulseRef.current("nod", 260);
      caretTrackerRef.current();

      if (position >= generated.length) {
        window.clearInterval(typingIntervalRef.current);
        typingIntervalRef.current = null;
        setIsGenerating(false);
        setSpeech("A strong one! I've copied it for you too.");

        if (navigator.clipboard?.writeText) {
          navigator.clipboard
            .writeText(generated)
            .then(() => showToast("Strong password generated & copied"))
            .catch(() => showToast("Strong password generated"));
        } else {
          showToast("Strong password generated");
        }
      }
    }, 45);
  };

  const switchMode = (nextMode) => {
    if (isSubmitting || nextMode === mode) return;

    if (typingIntervalRef.current) {
      window.clearInterval(typingIntervalRef.current);
      typingIntervalRef.current = null;
    }

    setMode(nextMode);
    setEmail("");
    setPassword("");
    setShowPassword(false);
    setCapsOn(false);
    setIsPeeking(false);
    setIsGenerating(false);
    setFocusedField(null);

    activeInputRef.current = null;

    setSpeech(
      nextMode === "signup"
        ? "Hi, I'm Mochi! Let's make a strong password."
        : "Welcome back! I'll keep my eyes on the form."
    );
  };

  const handleSubmit = async (event) => {
  event.preventDefault();

  if (submitDisabled) return;

  const isSignup = mode === "signup";
  const startedAt = Date.now();

  setIsSubmitting(true);

  setSpeech(
    isSignup
      ? "Checking your details... one moment!"
      : "Checking your sign-in details... hang on!"
  );

  pulseRef.current("nod", 320);
  pulseRef.current("jingle", 600);

  // Clear any previous processing timers.
  submitTimersRef.current.forEach((timer) => {
    window.clearTimeout(timer);
  });

  // Keep Mochi reacting while the real API request is running.
  const statusTimers = [
    window.setTimeout(() => {
      setSpeech(
        isSignup
          ? "Making sure everything looks good..."
          : "Checking your credentials..."
      );
      pulseRef.current("twitch", 460);
    }, 450),

    window.setTimeout(() => {
      setSpeech("Almost there! Just a moment...");
      pulseRef.current("nod", 320);
    }, 900),
  ];

  submitTimersRef.current = statusTimers;

  const clearStatusTimers = () => {
    statusTimers.forEach((timer) => window.clearTimeout(timer));
    submitTimersRef.current = [];
  };

  try {
    const API_URL = (
      process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000"
    ).replace(/\/+$/, "");

    const endpoint = isSignup ? "signup" : "signin";

    const response = await fetch(
      `${API_URL}/api/auth/${endpoint}`,
      {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email: email.trim(),
          password,
        }),
      }
    );

    const result = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(
        result.message || "Authentication failed. Please try again."
      );
    }

    // Keep the processing animation visible for a minimum duration.
    const remainingTime = Math.max(
      0,
      1100 - (Date.now() - startedAt)
    );

    if (remainingTime > 0) {
      await new Promise((resolve) => {
        window.setTimeout(resolve, remainingTime);
      });
    }

    clearStatusTimers();

    setSpeech(
      isSignup
        ? "Yay! Your account is ready. Welcome to CURA!"
        : "Welcome back! It's so good to see you again!"
    );

    pulseRef.current("celebrate", 1500);
    pulseRef.current("happy", 1500);
    pulseRef.current("jingle", 600);

    showToast(
      isSignup
        ? "Account created successfully!"
        : "Signed in successfully!"
    );

    // Backend has set the HttpOnly cookie.
    await new Promise((resolve) => {
      window.setTimeout(resolve, 900);
    });

    window.location.assign("/dashboard");
  } catch (error) {
    clearStatusTimers();

    const message =
      error instanceof TypeError
        ? "Can't reach CURA server. Please make sure the backend is running."
        : error.message;

    setSpeech(
      "Oops! Something went wrong. Let's try that again."
    );

    pulseRef.current("twitch", 460);
    showToast(message);
  } finally {
    clearStatusTimers();
    setIsSubmitting(false);
  }
};

  const moodClass =
    mode === "signup"
      ? MOODS[passwordAnalysis.score]
      : password.length > 0
        ? "mood-fair"
        : "mood-empty";

  const emailTilt =
    focusedField === "email" && email.length > 0 && !emailIsValid;

  const thumbsUp =
    !showPassword &&
    (
      (focusedField === "email" && emailIsValid) ||
      (mode === "signin" && emailIsValid && password.length > 0)
    );

  const buddyClassName = [
    "buddy",
    moodClass,
    emailTilt ? "tilt" : "",
    thumbsUp ? "thumbs-up" : "",
    showPassword ? "covered" : "",
    isPeeking ? "peek" : "",
    isSubmitting ? "processing" : "",
  ]
    .filter(Boolean)
    .join(" ");

  const cardStyle = {
    "--meter": COLORS[passwordAnalysis.score] || "#303037",
  };

  return (
    <div className="mochi-auth">
      <div className="blob blob-1" aria-hidden="true" />
      <div className="blob blob-2" aria-hidden="true" />

      <main
        className={`card ${mode === "signin" ? "signin-mode" : ""}`}
        id="card"
        style={cardStyle}
      >
        <section
          className="stage"
          id="stage"
          onPointerEnter={handleStageEnter}
          onPointerLeave={handleStageLeave}
        >
          <span className="stage-chip">
            <i />
            Meet Mochi
          </span>

          <svg className="deco deco-1" viewBox="0 0 24 24" aria-hidden="true">
            <ellipse cx="12" cy="15.5" rx="5" ry="4.2" />
            <circle cx="6" cy="10" r="2.2" />
            <circle cx="10" cy="6.5" r="2.2" />
            <circle cx="14" cy="6.5" r="2.2" />
            <circle cx="18" cy="10" r="2.2" />
          </svg>

          <svg className="deco deco-2" viewBox="0 0 24 24" aria-hidden="true">
            <ellipse cx="12" cy="15.5" rx="5" ry="4.2" />
            <circle cx="6" cy="10" r="2.2" />
            <circle cx="10" cy="6.5" r="2.2" />
            <circle cx="14" cy="6.5" r="2.2" />
            <circle cx="18" cy="10" r="2.2" />
          </svg>

          <svg className="deco deco-3" viewBox="0 0 24 24" aria-hidden="true">
            <ellipse cx="12" cy="15.5" rx="5" ry="4.2" />
            <circle cx="6" cy="10" r="2.2" />
            <circle cx="10" cy="6.5" r="2.2" />
            <circle cx="14" cy="6.5" r="2.2" />
            <circle cx="18" cy="10" r="2.2" />
          </svg>

          <svg
            ref={buddyRef}
            className={buddyClassName}
            id="buddy"
            viewBox="0 0 240 240"
            aria-hidden="true"
          >
            <defs>
              <radialGradient id="fur" cx=".35" cy=".28" r=".85">
                <stop offset="0" stopColor="#ffdcb8" />
                <stop offset=".55" stopColor="#ffb985" />
                <stop offset="1" stopColor="#ef9461" />
              </radialGradient>

              <radialGradient id="cream" cx=".4" cy=".3" r=".8">
                <stop offset="0" stopColor="#fffdf9" />
                <stop offset="1" stopColor="#ffe6d2" />
              </radialGradient>

              <radialGradient id="pink" cx=".4" cy=".3" r=".8">
                <stop offset="0" stopColor="#ffd3dc" />
                <stop offset="1" stopColor="#ff9fb3" />
              </radialGradient>

              <radialGradient id="gold" cx=".35" cy=".3" r=".8">
                <stop offset="0" stopColor="#fff4c2" />
                <stop offset="1" stopColor="#f3b42c" />
              </radialGradient>

              <radialGradient id="iris" cx=".5" cy=".78" r=".8">
                <stop offset="0" stopColor="#d98a45" />
                <stop offset=".45" stopColor="#5a3024" />
                <stop offset="1" stopColor="#26150f" />
              </radialGradient>

              <radialGradient id="yarn" cx=".35" cy=".3" r=".8">
                <stop offset="0" stopColor="#d4f5e5" />
                <stop offset="1" stopColor="#7fd3aa" />
              </radialGradient>

              <linearGradient id="cushion" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#ffd0c6" />
                <stop offset="1" stopColor="#ffa597" />
              </linearGradient>

              <filter id="clay" x="-20%" y="-20%" width="140%" height="150%">
                <feDropShadow
                  dx="0"
                  dy="5"
                  stdDeviation="4"
                  floodColor="#c4683a"
                  floodOpacity=".22"
                />
              </filter>

              <filter id="soft" x="-50%" y="-50%" width="200%" height="200%">
                <feGaussianBlur stdDeviation="5" />
              </filter>
            </defs>

            <ellipse className="shadow" cx="120" cy="238" rx="96" ry="7" />

            <path
              className="sparkle s1"
              d="M24 58 l3 9 9 3 -9 3 -3 9 -3 -9 -9 -3 9 -3z"
            />

            <path
              className="sparkle s2"
              d="M214 36 l2.5 7.5 7.5 2.5 -7.5 2.5 -2.5 7.5 -2.5 -7.5 -7.5 -2.5 7.5 -2.5z"
            />

            <path
              className="sparkle s3"
              d="M222 110 l3 9 9 3 -9 3 -3 9 -3 -9 -9 -3 9 -3z"
            />

            <path
              className="sparkle s4"
              d="M14 132 l2.5 7.5 7.5 2.5 -7.5 2.5 -2.5 7.5 -2.5 -7.5 -7.5 -2.5 7.5 -2.5z"
            />

            <ellipse
              cx="120"
              cy="222"
              rx="92"
              ry="16"
              fill="url(#cushion)"
              filter="url(#clay)"
            />

            <ellipse
              cx="112"
              cy="214"
              rx="66"
              ry="5"
              fill="#fff"
              opacity=".45"
              filter="url(#soft)"
            />

            <g className="yarn">
              <path
                className="yarn-thread"
                d="M44 222 C62 240 90 238 102 230"
              />
              <circle
                cx="32"
                cy="208"
                r="18"
                fill="url(#yarn)"
                filter="url(#clay)"
              />
              <path
                className="yarn-line"
                d="M17 202 q15 -10 30 4 M15 211 q17 -8 34 6 M21 221 q12 -6 22 2"
              />
            </g>

            <g className="float">
              <path
                className="tail"
                d="M168 206 C200 208 214 182 206 156 C202 142 212 130 222 132"
              />

              <ellipse
                cx="120"
                cy="194"
                rx="60"
                ry="34"
                fill="url(#fur)"
                filter="url(#clay)"
              />

              <ellipse
                cx="120"
                cy="198"
                rx="32"
                ry="22"
                fill="url(#cream)"
              />

              <g className="head">
                <g className="head-inner">
                  <g className="ear ear-l">
                    <path
                      d="M50 100 C44 66 50 40 60 32 C74 36 96 54 106 68Z"
                      fill="url(#fur)"
                      filter="url(#clay)"
                    />
                    <path
                      d="M60 84 C58 64 62 50 66 46 C74 50 86 60 92 68Z"
                      fill="url(#pink)"
                    />
                  </g>

                  <g className="ear ear-r">
                    <path
                      d="M190 100 C196 66 190 40 180 32 C166 36 144 54 134 68Z"
                      fill="url(#fur)"
                      filter="url(#clay)"
                    />
                    <path
                      d="M180 84 C182 64 178 50 174 46 C166 50 154 60 148 68Z"
                      fill="url(#pink)"
                    />
                  </g>

                  <ellipse
                    cx="120"
                    cy="120"
                    rx="80"
                    ry="64"
                    fill="url(#fur)"
                    filter="url(#clay)"
                  />

                  <ellipse
                    cx="88"
                    cy="82"
                    rx="30"
                    ry="14"
                    fill="#fff"
                    opacity=".45"
                    filter="url(#soft)"
                  />

                  <path
                    className="stripe"
                    d="M110 58 q2 10 0 16 M120 56 q2 12 0 20 M130 58 q2 10 0 16"
                  />

                  <ellipse cx="106" cy="146" rx="18" ry="13" fill="url(#cream)" />
                  <ellipse cx="134" cy="146" rx="18" ry="13" fill="url(#cream)" />

                  <g className="whiskers">
                    <path
                      className="whisker"
                      d="M78 142 L52 136 M78 150 L54 154"
                    />
                    <path
                      className="whisker"
                      d="M162 142 L188 136 M162 150 L186 154"
                    />
                  </g>

                  <ellipse className="cheek" cx="72" cy="132" rx="12" ry="7" />
                  <ellipse className="cheek" cx="168" cy="132" rx="12" ry="7" />

                  <path className="brow brow-l" d="M82 92 Q92 88 102 92" />
                  <path className="brow brow-r" d="M138 92 Q148 88 158 92" />

                  <g className="eye eye-l" transform="translate(92 116)">
                    <g className="lid">
                      <circle className="white" r="15" />
                      <ellipse className="eyeball" rx="13" ry="15" fill="url(#iris)" />

                      <g className="pupil">
                        <ellipse className="core" rx="7" ry="9" />
                      </g>

                      <ellipse className="eye-rim" rx="13" ry="15" />
                      <circle className="glint" cx="4.5" cy="-6" r="4.2" />
                      <circle className="glint" cx="-4.5" cy="5.5" r="2" />
                      <circle className="glint glint-star" cx="-3" cy="-8" r="1.4" />

                      <path
                        className="lash"
                        d="M-11 -8 l-6 -4 M-13 -3 l-6 -1"
                      />
                    </g>

                    <path className="happy-eye" d="M-11 4 Q0 -11 11 4" />
                  </g>

                  <g className="eye eye-r" transform="translate(148 116)">
                    <g className="lid">
                      <circle className="white" r="15" />
                      <ellipse className="eyeball" rx="13" ry="15" fill="url(#iris)" />

                      <g className="pupil">
                        <ellipse className="core" rx="7" ry="9" />
                      </g>

                      <ellipse className="eye-rim" rx="13" ry="15" />
                      <circle className="glint" cx="4.5" cy="-6" r="4.2" />
                      <circle className="glint" cx="-4.5" cy="5.5" r="2" />
                      <circle className="glint glint-star" cx="-3" cy="-8" r="1.4" />

                      <path
                        className="lash"
                        d="M11 -8 l6 -4 M13 -3 l6 -1"
                      />
                    </g>

                    <path className="happy-eye" d="M-11 4 Q0 -11 11 4" />
                  </g>

                  <path
                    d="M113 136 Q120 132 127 136 Q124 143 120 144 Q116 143 113 136Z"
                    fill="url(#pink)"
                  />

                  <path
                    className="mouth"
                    id="mouth"
                    d="M110 152 Q120 156 130 152 Q120 156 110 152Z"
                  />

                  <path
                    className="sweat"
                    d="M190 96 C184 106 184 112 190 114 C196 112 196 106 190 96Z"
                  />
                </g>
              </g>

              <path className="collar" d="M80 176 Q120 198 160 176" />

              <g className="bell">
                <circle
                  cx="120"
                  cy="195"
                  r="8"
                  fill="url(#gold)"
                  filter="url(#clay)"
                />
                <path className="bell-slit" d="M115 197 h10" />
                <circle cx="120" cy="199.5" r="1.6" fill="#c98a1a" />
              </g>

              <g className="paw paw-l">
                <ellipse
                  cx="94"
                  cy="214"
                  rx="22"
                  ry="16"
                  fill="url(#cream)"
                  filter="url(#clay)"
                />
                <path className="toe" d="M87 220 v-6 M94 221 v-7 M101 220 v-6" />
              </g>

              <g className="paw paw-r">
                <ellipse
                  cx="146"
                  cy="214"
                  rx="22"
                  ry="16"
                  fill="url(#cream)"
                  filter="url(#clay)"
                />
                <path className="toe" d="M139 220 v-6 M146 221 v-7 M153 220 v-6" />
              </g>

              <g transform="translate(184 140)">
                <g className="thumb">
                  <rect
                    x="5"
                    y="0"
                    width="12"
                    height="26"
                    rx="6"
                    fill="url(#cream)"
                    filter="url(#clay)"
                  />
                  <rect
                    x="0"
                    y="16"
                    width="32"
                    height="27"
                    rx="12"
                    fill="url(#cream)"
                    filter="url(#clay)"
                  />
                  <path className="toe" d="M17 24 h10 M17 32 h10" />
                </g>
              </g>
            </g>
          </svg>

          <p className="speech" aria-live="polite">
            {speech}
          </p>
        </section>

        <section className="panel">
          <header>
            <span className="badge">
              {mode === "signup" ? "Secure sign up" : "Welcome back"}
            </span>

            <h1>
              {mode === "signup" ? "Create your account" : "Sign in to CURA"}
            </h1>

            <p className="sub">
              {mode === "signup"
                ? "Pick a password that even Mochi can't guess."
                : "Good to see you again. Mochi has been waiting."}
            </p>
          </header>

          <form id="form" onSubmit={handleSubmit} noValidate>
            <div className="field">
              <label htmlFor="email">Email</label>

              <div
                className={`input-wrap ${emailIsValid ? "is-valid" : ""}`}
                id="emailWrap"
              >
                <svg className="ico" viewBox="0 0 24 24" aria-hidden="true">
                  <rect x="3" y="5" width="18" height="14" rx="3" />
                  <path d="m4 7 8 6 8-6" />
                </svg>

                <input
                  id="email"
                  name="email"
                  type="email"
                  value={email}
                  onChange={handleEmailChange}
                  onFocus={handleEmailFocus}
                  onBlur={handleInputBlur}
                  onKeyUp={() => caretTrackerRef.current()}
                  onClick={() => caretTrackerRef.current()}
                  onSelect={() => caretTrackerRef.current()}
                  placeholder="you@example.com"
                  autoComplete="email"
                  spellCheck="false"
                  aria-invalid={email.length > 0 && !emailIsValid}
                />

                <svg
                  className="ico valid"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path d="m5 12 5 5 9-10" />
                </svg>
              </div>
            </div>

            <div className="field">
              <div className="field-head">
                <label htmlFor="password">Password</label>

                {mode === "signup" && (
                  <button
                    type="button"
                    className="link-btn"
                    id="generate"
                    onClick={handleGeneratePassword}
                    disabled={isGenerating || isSubmitting}
                  >
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1" />
                    </svg>
                    {isGenerating ? "Generating" : "Generate"}
                  </button>
                )}
              </div>

              <div
                className={`input-wrap ${passwordFieldIsValid ? "is-valid" : ""} ${capsOn ? "caps-on" : ""
                  }`}
                id="pwWrap"
              >
                <svg className="ico" viewBox="0 0 24 24" aria-hidden="true">
                  <rect x="4" y="11" width="16" height="10" rx="2.5" />
                  <path d="M8 11V7a4 4 0 0 1 8 0v4" />
                </svg>

                <input
                  ref={passwordRef}
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={handlePasswordChange}
                  onFocus={handlePasswordFocus}
                  onBlur={handleInputBlur}
                  onKeyDown={handleCapsLock}
                  onKeyUp={(event) => {
                    handleCapsLock(event);
                    caretTrackerRef.current();
                  }}
                  onClick={() => caretTrackerRef.current()}
                  onSelect={() => caretTrackerRef.current()}
                  placeholder={
                    mode === "signup"
                      ? "Enter a password"
                      : "Enter your password"
                  }
                  autoComplete={
                    mode === "signup" ? "new-password" : "current-password"
                  }
                  spellCheck="false"
                  aria-invalid={
                    mode === "signup" &&
                    password.length > 0 &&
                    !signupPasswordIsValid
                  }
                />

                <span className="caps" aria-live="polite">
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M12 4 4 12h4v4h8v-4h4L12 4ZM8 20h8" />
                  </svg>
                  Caps
                </span>

                <button
                  type="button"
                  className="toggle"
                  id="toggle"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                  onPointerDown={(event) => event.preventDefault()}
                  onClick={togglePasswordVisibility}
                >
                  <svg
                    className="i-on"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
                    <circle cx="12" cy="12" r="3" />
                  </svg>

                  <svg
                    className="i-off"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <path d="M3 3l18 18" />
                    <path d="M10.6 5.1A10.4 10.4 0 0 1 12 5c6.5 0 10 7 10 7a17.6 17.6 0 0 1-3.2 4.1M6.6 6.6C3.9 8.4 2 12 2 12s3.5 7 10 7c1.9 0 3.6-.6 5-1.4" />
                    <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
                  </svg>
                </button>
              </div>
            </div>

            {mode === "signup" ? (
              <>
                <div className="meter">
                  <div className="meter-track">
                    {[0, 1, 2, 3].map((segment) => {
                      const amount = Math.max(
                        0,
                        Math.min(
                          1,
                          (passwordAnalysis.percent - segment * 25) / 25
                        )
                      );

                      return (
                        <span className="seg" key={segment}>
                          <i style={{ width: `${amount * 100}%` }} />
                        </span>
                      );
                    })}
                  </div>

                  <div className="meter-info">
                    <span className="meter-label">
                      {LABELS[passwordAnalysis.score]}
                    </span>

                    <span className="meter-crack">
                      {password
                        ? `Rough estimate: ${passwordAnalysis.crack}`
                        : ""}
                    </span>
                  </div>
                </div>

                <ul className="rules" id="rules">
                  {PASSWORD_RULES.map((rule) => {
                    const passed = passwordAnalysis.rules[rule.key];

                    return (
                      <li
                        key={rule.key}
                        className={passed ? "ok" : ""}
                        data-rule={rule.key}
                      >
                        <span className="tick">
                          <svg viewBox="0 0 24 24" aria-hidden="true">
                            <path d="m5 12 5 5 9-10" />
                          </svg>
                        </span>
                        {rule.label}
                      </li>
                    );
                  })}
                </ul>
              </>
            ) : (
              <p className="form-note">
                Mochi is keeping an eye on the form while you sign in.
              </p>
            )}

            <button
              type="submit"
              className={`submit ${isSubmitting ? "loading" : ""}`}
              id="submit"
              disabled={submitDisabled}
            >
              <span className="submit-text">
                {isSubmitting
                  ? "Processing..."
                  : mode === "signup"
                    ? "Create account"
                    : "Sign in"}
              </span>

              <span className="spinner" aria-hidden="true" />
            </button>

            <p className="signin">
              {mode === "signup" ? (
                <>
                  Already have an account?{" "}
                  <a
                    href="#signin"
                    onClick={(event) => {
                      event.preventDefault();
                      switchMode("signin");
                    }}
                  >
                    Sign in
                  </a>
                </>
              ) : (
                <>
                  New to CURA?{" "}
                  <a
                    href="#signup"
                    onClick={(event) => {
                      event.preventDefault();
                      switchMode("signup");
                    }}
                  >
                    Create account
                  </a>
                </>
              )}
            </p>
          </form>
        </section>
      </main>

      <div
        className={`toast ${toastVisible ? "show" : ""}`}
        id="toast"
        role="status"
        aria-live="polite"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="m5 12 5 5 9-10" />
        </svg>
        <span>{toastMessage}</span>
      </div>
    </div>
  );
}