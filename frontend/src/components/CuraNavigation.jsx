
"use client";

import { useEffect, useState } from "react";

const navigationItems = [
  { label: "Home", target: "home", icon: "home" },
  { label: "Platform", target: "platform", icon: "grid" },
  { label: "Telemetry", target: "telemetry", icon: "activity" },
  { label: "Integrations", target: "integrations", icon: "layers" },
  { label: "Get Started", target: "launch", icon: "rocket" },
];

function NavigationIcon({ name }) {
  const icons = {
    home: (
      <>
        <path d="m3 10 9-7 9 7" />
        <path d="M5.5 9.5V21h13V9.5" />
        <path d="M9.5 21v-6.5h5V21" />
      </>
    ),

    grid: (
      <>
        <rect x="3.5" y="3.5" width="7" height="7" rx="1.5" />
        <rect x="13.5" y="3.5" width="7" height="7" rx="1.5" />
        <rect x="3.5" y="13.5" width="7" height="7" rx="1.5" />
        <rect x="13.5" y="13.5" width="7" height="7" rx="1.5" />
      </>
    ),

    activity: (
      <path d="M3 12h4l3-7 5 14 3-7h3" />
    ),

    layers: (
      <>
        <path d="m12 3 9 5-9 5-9-5 9-5Z" />
        <path d="m3 12 9 5 9-5" />
        <path d="m3 16 9 5 9-5" />
      </>
    ),

    rocket: (
      <>
        <path d="M12 15 9 12c1-4 4-7 10-9 0 6-2 9-7 12Z" />
        <path d="m9 12-4 1-2 4 6-1" />
        <path d="m12 15-1 4-4 2 1-6" />
        <circle cx="15" cy="9" r="1.5" />
      </>
    ),
  };

  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {icons[name]}
    </svg>
  );
}

export default function CuraNavigation() {
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    const updateActiveLink = () => {
      const marker = window.innerHeight * 0.3;
      let currentIndex = 0;

      navigationItems.forEach((item, index) => {
        const section = document.getElementById(item.target);

        if (section && section.getBoundingClientRect().top <= marker) {
          currentIndex = index;
        }
      });

      setActiveIndex(currentIndex);
    };

    window.addEventListener("scroll", updateActiveLink, {
      passive: true,
    });

    updateActiveLink();

    return () => {
      window.removeEventListener("scroll", updateActiveLink);
    };
  }, []);

  return (
    <nav
      className="cura-magic-navigation"
      aria-label="Main navigation"
      style={{ "--active-index": activeIndex }}
    >
      <ul>
        {navigationItems.map((item, index) => (
          <li
            key={item.target}
            className={activeIndex === index ? "active" : ""}
          >
            <a
              href={`#${item.target}`}
              title={item.label}
              aria-label={item.label}
              aria-current={
                activeIndex === index ? "location" : undefined
              }
              onClick={() => setActiveIndex(index)}
            >
              <span className="cura-magic-icon">
                <NavigationIcon name={item.icon} />
              </span>
            </a>
          </li>
        ))}

        <span
          className="cura-magic-indicator"
          aria-hidden="true"
        />
      </ul>
    </nav>
  );
}
