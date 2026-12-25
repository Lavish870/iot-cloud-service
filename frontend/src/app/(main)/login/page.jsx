"use client";

import { useEffect, useRef, useState } from "react";

const API_URL = (
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000"
).replace(/\/+$/, "");

const EMAIL_PATTERN = /^\S+@\S+\.\S{2,}$/;

const wait = (ms) =>
  new Promise((resolve) => window.setTimeout(resolve, ms));

function CuraLogo() {
  return (
    <div className="cura-impossible-brand">
      <svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
        <path
          d="M49 13 A26 26 0 1 0 49 51"
          stroke="currentColor"
          strokeWidth="5.5"
        />
        <path
          d="M43 19 A19 19 0 1 0 43 45"
          stroke="currentColor"
          strokeWidth="5"
        />
        <path
          d="M34 17 A16 16 0 0 1 34 47"
          stroke="currentColor"
          strokeWidth="4.5"
        />
        <circle cx="32" cy="32" r="5" fill="#FF4F00" />
      </svg>

      <span>
        <strong>
          CUR<span>A</span>
        </strong>
        <small>IoT CLOUD PLATFORM</small>
      </span>
    </div>
  );
}

function Icon({ name, className = "" }) {
  const icons = {
    email: (
      <>
        <rect x="3" y="5" width="18" height="14" rx="3" />
        <path d="m4 7 8 6 8-6" />
      </>
    ),
    lock: (
      <>
        <rect x="5" y="11" width="14" height="10" rx="2.5" />
        <path d="M8 11V8a4 4 0 0 1 8 0v3" />
      </>
    ),
    eye: (
      <>
        <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
        <circle cx="12" cy="12" r="3" />
        <path className="slash" d="M4 4l16 16" />
      </>
    ),
    check: <path d="m6 12.5 4 4 8-9" />,
    spark: (
      <path d="m12 2 1.8 7.2L21 11l-7.2 1.8L12 20l-1.8-7.2L3 11l7.2-1.8L12 2Z" />
    ),
  };

  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      {icons[name]}
    </svg>
  );
}

export default function LoginPage() {
  const [mode, setMode] = useState("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);

  const [errors, setErrors] = useState({
    email: false,
    password: false,
  });

  const [toastMessage, setToastMessage] = useState("");
  const [toastVisible, setToastVisible] = useState(false);

  const cardRef = useRef(null);
  const emailRef = useRef(null);
  const passwordRef = useRef(null);
  const dockRef = useRef(null);
  const ctaRef = useRef(null);
  const socketRef = useRef(null);
  const tetherRef = useRef(null);
  const lineRef = useRef(null);
  const anchorRef = useRef(null);

  const escapeRef = useRef(() => {});
  const toastTimerRef = useRef(null);

  const emailIsValid = EMAIL_PATTERN.test(email.trim());
  const passwordIsValid = password.length >= 8;
  const validCount =
    Number(emailIsValid) + Number(passwordIsValid);
  const formIsReady = validCount === 2;

  // Refs let the animation read the latest form state
  // without restarting the animation loop on every keystroke.
  const validCountRef = useRef(validCount);
  const submittingRef = useRef(isSubmitting);

  validCountRef.current = validCount;
  submittingRef.current = isSubmitting;

  /* -----------------------------------------------
     TOAST MESSAGE
  ------------------------------------------------ */

  function showToast(message) {
    setToastMessage(message);
    setToastVisible(true);

    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }

    toastTimerRef.current = window.setTimeout(() => {
      setToastVisible(false);
    }, 3200);
  }

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  /* -----------------------------------------------
     FORM INPUTS
  ------------------------------------------------ */

  function handleEmailChange(event) {
    setEmail(event.target.value);

    setErrors((current) => ({
      ...current,
      email: false,
    }));
  }

  function handlePasswordChange(event) {
    setPassword(event.target.value);

    setErrors((current) => ({
      ...current,
      password: false,
    }));
  }

  function handleEmailBlur() {
    if (email.length > 0 && !emailIsValid) {
      setErrors((current) => ({
        ...current,
        email: true,
      }));
    }
  }

  function handlePasswordBlur() {
    if (password.length > 0 && !passwordIsValid) {
      setErrors((current) => ({
        ...current,
        password: true,
      }));
    }
  }

  /* -----------------------------------------------
     PASSWORD VISIBILITY
  ------------------------------------------------ */

  function togglePasswordVisibility() {
    setShowPassword((current) => !current);

    window.requestAnimationFrame(() => {
      passwordRef.current?.focus();
    });
  }

  /* -----------------------------------------------
     FORGOT PASSWORD
     No password-reset endpoint exists in the backend yet.
  ------------------------------------------------ */

  function handleForgotPassword() {
    showToast(
      "Password recovery is not available yet. Please contact your CURA administrator."
    );
  }

  /* -----------------------------------------------
     MODE SWITCH
     Login and signup both use this existing route.
  ------------------------------------------------ */

  function switchMode(nextMode) {
    if (isSubmitting || nextMode === mode) return;

    setMode(nextMode);
    setEmail("");
    setPassword("");
    setShowPassword(false);
    setIsSuccess(false);

    setErrors({
      email: false,
      password: false,
    });
  }

  /* -----------------------------------------------
     AUTHENTICATION
     Existing backend endpoints:
     POST /api/auth/signin
     POST /api/auth/signup
  ------------------------------------------------ */

  async function handleSubmit(event) {
    event.preventDefault();

    if (isSubmitting) return;

    const currentEmailIsValid =
      EMAIL_PATTERN.test(email.trim());

    const currentPasswordIsValid =
      password.length >= 8;

    if (!currentEmailIsValid || !currentPasswordIsValid) {
      setErrors({
        email: !currentEmailIsValid,
        password: !currentPasswordIsValid,
      });

      if (!currentEmailIsValid) {
        emailRef.current?.focus();
      } else {
        passwordRef.current?.focus();
      }

      return;
    }

    const isSignup = mode === "signup";
    const startedAt = Date.now();

    setIsSubmitting(true);

    try {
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
          result.message ||
            "Authentication failed. Please try again."
        );
      }

      // Keep the success state visible briefly.
      const remainingTime = Math.max(
        0,
        800 - (Date.now() - startedAt)
      );

      if (remainingTime > 0) {
        await wait(remainingTime);
      }

      setIsSuccess(true);

      showToast(
        isSignup
          ? "Account created successfully!"
          : "Signed in successfully!"
      );

      // The backend has already set the HttpOnly auth cookie.
      await wait(650);

      window.location.assign("/dashboard");
    } catch (error) {
      const message =
        error instanceof TypeError
          ? "Cannot reach CURA server. Please check that the backend is running."
          : error.message;

      showToast(message);
    } finally {
      setIsSubmitting(false);
    }
  }

  /* -----------------------------------------------
     RUNAWAY BUTTON ANIMATION
  ------------------------------------------------ */

  useEffect(() => {
    const dock = dockRef.current;
    const cta = ctaRef.current;
    const socket = socketRef.current;
    const tether = tetherRef.current;
    const line = lineRef.current;
    const anchor = anchorRef.current;

    if (!dock || !cta || !socket || !tether || !line || !anchor) {
      return undefined;
    }

    const finePointer = window.matchMedia(
      "(pointer: fine)"
    ).matches;

    const clamp = (value, min, max) =>
      Math.min(Math.max(value, min), max);

    const position = { x: 0, y: 0 };
    const velocity = { x: 0, y: 0 };
    const target = { x: 0, y: 0 };

    let tilt = 0;
    let mouse = null;
    let lastEscape = 0;
    let lastTime = performance.now();
    let animationFrame = 0;

    function limits() {
      const rect = dock.getBoundingClientRect();

      return {
        rect,
        maxX: Math.max(
          0,
          (rect.width - cta.offsetWidth) / 2 - 8
        ),
        maxY: Math.max(
          0,
          (rect.height - cta.offsetHeight) / 2 - 6
        ),
      };
    }

    function escape() {
      const { maxX } = limits();

      target.x = position.x > 0 ? -maxX : maxX;
      lastEscape = performance.now();
    }

    escapeRef.current = escape;

    function handlePointerMove(event) {
      if (event.pointerType === "mouse") {
        mouse = {
          x: event.clientX,
          y: event.clientY,
        };
      }
    }

    function handlePointerLeave() {
      mouse = null;
    }

    function handleResize() {
      target.x = 0;
      target.y = 0;
    }

    function frame(now) {
      const delta = clamp(
        (now - lastTime) / 16.667,
        0,
        2
      );

      lastTime = Math.max(lastTime, now);

      const completedFields = validCountRef.current;

      const calm =
        completedFields === 2 ||
        submittingRef.current ||
        !finePointer;

      const { rect, maxX, maxY } = limits();

      let near = false;

      // Push the button away from the cursor.
      if (!calm && mouse) {
        const dx =
          rect.left +
          rect.width / 2 +
          position.x -
          mouse.x;

        const dy =
          rect.top +
          rect.height / 2 +
          position.y -
          mouse.y;

        const distance = Math.hypot(dx, dy) || 0.001;

        const radius =
          completedFields === 0 ? 160 : 120;

        const power =
          completedFields === 0 ? 14 : 5;

        if (distance < radius) {
          near = true;

          const t = (radius - distance) / radius;
          const push = t * t * (3 - 2 * t);

          target.x +=
            (dx / distance) *
            push *
            power *
            delta;

          target.y +=
            (dy / distance) *
            push *
            power *
            0.4 *
            delta;

          const constrainedX = clamp(
            target.x,
            -maxX,
            maxX
          );

          if (
            constrainedX !== target.x &&
            distance < radius * 0.6 &&
            now - lastEscape > 700
          ) {
            escape();
          } else {
            target.x = constrainedX;
          }
        }
      }

      target.x = clamp(target.x, -maxX, maxX);
      target.y = clamp(target.y, -maxY, maxY);

      // Pull the button back when the cursor moves away.
      if (!near) {
        const pull =
          1 -
          Math.pow(
            1 - (calm ? 0.1 : 0.02),
            delta
          );

        target.x -= target.x * pull;
        target.y -= target.y * pull;
      }

      // Spring physics.
      const stiffness = calm
        ? 0.07
        : completedFields === 0
          ? 0.09
          : 0.045;

      const damping = Math.pow(
        calm ? 0.74 : 0.8,
        delta
      );

      velocity.x =
        (
          velocity.x +
          (target.x - position.x) *
            stiffness *
            delta
        ) * damping;

      velocity.y =
        (
          velocity.y +
          (target.y - position.y) *
            stiffness *
            delta
        ) * damping;

      const speed = Math.hypot(
        velocity.x,
        velocity.y
      );

      if (speed > 11) {
        velocity.x *= 11 / speed;
        velocity.y *= 11 / speed;
      }

      position.x = clamp(
        position.x + velocity.x * delta,
        -maxX,
        maxX
      );

      position.y = clamp(
        position.y + velocity.y * delta,
        -maxY,
        maxY
      );

      // Button tilt.
      const lean = clamp(
        velocity.x * 1.6,
        -10,
        10
      );

      tilt = clamp(
        tilt +
          (lean - tilt) *
            (1 - Math.pow(0.85, delta)),
        -10,
        10
      );

      cta.style.transform = `
        translate(-50%, -50%)
        translate(
          ${position.x.toFixed(2)}px,
          ${position.y.toFixed(2)}px
        )
        rotate(${tilt.toFixed(2)}deg)
      `;

      // Tether line from home position to moving button.
      const visibility = clamp(
        (Math.hypot(position.x, position.y) - 6) / 40,
        0,
        1
      );

      const centerX = rect.width / 2;
      const centerY = rect.height / 2;

      line.setAttribute("x1", centerX);
      line.setAttribute("y1", centerY);
      line.setAttribute("x2", centerX + position.x);
      line.setAttribute("y2", centerY + position.y);

      anchor.setAttribute("cx", centerX);
      anchor.setAttribute("cy", centerY);

      tether.style.opacity = visibility;
      socket.style.opacity = visibility * 0.9;

      socket.style.setProperty(
        "--w",
        `${cta.offsetWidth}px`
      );

      animationFrame =
        window.requestAnimationFrame(frame);
    }

    window.addEventListener(
      "pointermove",
      handlePointerMove
    );

    document.documentElement.addEventListener(
      "pointerleave",
      handlePointerLeave
    );

    window.addEventListener("resize", handleResize);

    animationFrame =
      window.requestAnimationFrame(frame);

    return () => {
      window.removeEventListener(
        "pointermove",
        handlePointerMove
      );

      document.documentElement.removeEventListener(
        "pointerleave",
        handlePointerLeave
      );

      window.removeEventListener("resize", handleResize);

      window.cancelAnimationFrame(animationFrame);

      escapeRef.current = () => {};
    };
  }, []);

  /* -----------------------------------------------
     BUTTON POINTER EVENTS
  ------------------------------------------------ */

  function handleButtonPointerDown(event) {
    if (
      window.matchMedia("(pointer: fine)").matches &&
      event.pointerType === "mouse" &&
      validCountRef.current < 2
    ) {
      event.preventDefault();
      escapeRef.current();
    }
  }

  function handleButtonClick(event) {
    if (
      window.matchMedia("(pointer: fine)").matches &&
      event.detail > 0 &&
      validCountRef.current < 2
    ) {
      event.preventDefault();
    }
  }

  /* -----------------------------------------------
     RENDER
  ------------------------------------------------ */

  const isSignup = mode === "signup";

  return (
    <main className="cura-impossible-auth">
      <div
        className="cura-impossible-glow cura-impossible-glow-one"
        aria-hidden="true"
      />

      <div
        className="cura-impossible-glow cura-impossible-glow-two"
        aria-hidden="true"
      />

      <div className="cura-impossible-content">
        <CuraLogo />

        <section
          ref={cardRef}
          className={[
            "cura-impossible-card",
            isSuccess ? "success" : "",
          ]
            .filter(Boolean)
            .join(" ")}
        >
          <div className="cura-impossible-topline">
            <span className="cura-impossible-status-dot" />
            SECURE ACCESS
          </div>

          <header>
            <p className="cura-impossible-eyebrow">
              {isSignup ? "GET STARTED WITH CURA" : "WELCOME BACK"}
            </p>

            <h1>
              {isSignup
                ? "Create your account"
                : "Welcome back"}
            </h1>

            <p className="cura-impossible-sub">
              {isSignup
                ? "Set up your account and bring your IoT workspace together."
                : "Enter your details to access your CURA workspace."}
            </p>
          </header>

          <form onSubmit={handleSubmit} noValidate>
            {/* EMAIL FIELD */}

            <div
              className={[
                "cura-impossible-field",
                emailIsValid ? "valid" : "",
                errors.email ? "error" : "",
              ]
                .filter(Boolean)
                .join(" ")}
            >
              <label htmlFor="cura-auth-email">
                Work email
              </label>

              <div className="cura-impossible-control">
                <Icon name="email" />

                <input
                  ref={emailRef}
                  id="cura-auth-email"
                  name="email"
                  type="email"
                  value={email}
                  onChange={handleEmailChange}
                  onBlur={handleEmailBlur}
                  placeholder="name@domain.com"
                  autoComplete="email"
                  spellCheck="false"
                  aria-invalid={errors.email}
                  required
                />

                <span className="ok">
                  <Icon name="check" />
                </span>
              </div>

              {errors.email && (
                <small className="cura-impossible-error">
                  Enter a valid email address.
                </small>
              )}
            </div>

            {/* PASSWORD FIELD */}

            <div
              className={[
                "cura-impossible-field",
                passwordIsValid ? "valid" : "",
                errors.password ? "error" : "",
              ]
                .filter(Boolean)
                .join(" ")}
            >
              <div className="cura-impossible-label-row">
                <label htmlFor="cura-auth-password">
                  Password
                </label>

                {!isSignup && (
                  <button
                    type="button"
                    className="cura-impossible-link"
                    onClick={handleForgotPassword}
                  >
                    Lost it?
                  </button>
                )}
              </div>

              <div className="cura-impossible-control">
                <Icon name="lock" />

                <input
                  ref={passwordRef}
                  id="cura-auth-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={handlePasswordChange}
                  onBlur={handlePasswordBlur}
                  placeholder="Min. 8 characters"
                  autoComplete={
                    isSignup ? "new-password" : "current-password"
                  }
                  aria-invalid={errors.password}
                  required
                />

                <button
                  type="button"
                  className={[
                    "eye",
                    showPassword ? "on" : "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                  onPointerDown={(event) =>
                    event.preventDefault()
                  }
                  onClick={togglePasswordVisibility}
                  aria-label={
                    showPassword
                      ? "Hide password"
                      : "Show password"
                  }
                  aria-pressed={showPassword}
                >
                  <Icon name="eye" />
                </button>

                <span className="ok">
                  <Icon name="check" />
                </span>
              </div>

              {errors.password && (
                <small className="cura-impossible-error">
                  Password must contain at least 8 characters.
                </small>
              )}

              {isSignup && (
                <small className="cura-impossible-hint">
                  Use at least 8 characters. Avoid common passwords.
                </small>
              )}
            </div>

            {/* RUNAWAY BUTTON */}

            <div
              ref={dockRef}
              className="cura-impossible-dock"
            >
              <span
                ref={socketRef}
                className="socket"
              />

              <svg
                ref={tetherRef}
                className="tether"
                aria-hidden="true"
              >
                <line ref={lineRef} />
                <circle
                  ref={anchorRef}
                  r="4"
                />
              </svg>

              <button
                ref={ctaRef}
                type="submit"
                className={[
                  "cta",
                  formIsReady ? "ready" : "",
                  isSubmitting ? "loading" : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
                disabled={isSubmitting}
                onPointerDown={handleButtonPointerDown}
                onClick={handleButtonClick}
              >
                <span className="label">
                  {isSubmitting
                    ? "Please wait..."
                    : isSignup
                      ? "Create account"
                      : "Continue"}
                </span>

                <span className="spinner" />
              </button>
            </div>
          </form>

          {/* SIGNUP / SIGNIN SWITCH */}

          <div className="cura-impossible-foot">
            {isSignup ? (
              <>
                Already have an account?{" "}
                <button
                  type="button"
                  onClick={() => switchMode("signin")}
                >
                  Sign in
                </button>
              </>
            ) : (
              <>
                Don't have an account?{" "}
                <button
                  type="button"
                  onClick={() => switchMode("signup")}
                >
                  Sign up free
                </button>
              </>
            )}
          </div>
        </section>

        <p className="cura-impossible-footer-note">
          <Icon name="spark" />
          Your devices. Your data. Your control.
        </p>
      </div>

      {/* TOAST */}

      <div
        className={[
          "cura-impossible-toast",
          toastVisible ? "show" : "",
        ]
          .filter(Boolean)
          .join(" ")}
        role="status"
        aria-live="polite"
      >
        <span className="cura-impossible-toast-icon">
          <Icon name="check" />
        </span>

        <span>{toastMessage}</span>
      </div>
    </main>
  );
}