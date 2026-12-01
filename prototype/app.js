/* Lume Studio, small interactions only. No libraries. */

(function () {
  "use strict";

  var header = document.querySelector("[data-header]");
  var heroEl = document.querySelector(".hero");
  var motionPref = window.matchMedia("(prefers-reduced-motion: reduce)");
  var narrowPref = window.matchMedia("(max-width: 767px)");

  /* In-frame media drift -------------------------------------------------- */
  /* The frame holds its crop; only the photograph inside it travels. */
  var driftNodes = Array.prototype.slice
    .call(document.querySelectorAll("[data-drift]"))
    .map(function (frame) {
      return {
        frame: frame,
        img: frame.querySelector("img"),
        scale: frame.classList.contains("visit-map") ? 1.04 : 1.06,
        last: 0,
        written: false
      };
    })
    .filter(function (node) {
      return !!node.img;
    });

  var clearDrift = function () {
    driftNodes.forEach(function (node) {
      if (!node.written) return;
      node.frame.style.removeProperty("--drift");
      node.written = false;
      node.last = 0;
    });
  };

  var updateDrift = function () {
    if (!driftNodes.length) return;

    if (motionPref.matches || narrowPref.matches) {
      clearDrift();
      return;
    }

    var vh = window.innerHeight || document.documentElement.clientHeight;

    driftNodes.forEach(function (node) {
      var rect = node.frame.getBoundingClientRect();
      if (!rect.height || rect.bottom < 0 || rect.top > vh) return;

      /* Never travel further than the scale leaves room for. */
      var room = (rect.height * (node.scale - 1)) / 2 - 3;
      var max = Math.min(12, rect.height * 0.03, Math.max(0, room));
      var progress = (rect.top + rect.height / 2 - vh / 2) / vh;
      var value = Math.max(-max, Math.min(max, progress * -24));

      if (Math.abs(value - node.last) < 0.5) return;
      node.frame.style.setProperty("--drift", value.toFixed(2) + "px");
      node.last = value;
      node.written = true;
    });
  };

  /* One passive scroll listener: header state, hero compression, drift --- */
  var ticking = false;

  var updateScroll = function () {
    var y = window.pageYOffset || document.documentElement.scrollTop;

    if (header) header.classList.toggle("is-scrolled", y > 120);

    if (heroEl) {
      if (motionPref.matches) {
        heroEl.style.removeProperty("--hero-track");
        heroEl.style.removeProperty("--hero-scale");
      } else {
        var t = Math.min(1, Math.max(0, y / 200));
        heroEl.style.setProperty("--hero-track", (-0.035 - 0.015 * t).toFixed(4) + "em");
        heroEl.style.setProperty("--hero-scale", (1.04 - 0.04 * t).toFixed(4));
      }
    }

    updateDrift();
    ticking = false;
  };

  window.addEventListener(
    "scroll",
    function () {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(updateScroll);
    },
    { passive: true }
  );

  updateScroll();

  /* About Us disclosure --------------------------------------------------- */
  var drop = document.querySelector("[data-drop]");
  var dropToggle = document.querySelector("[data-drop-toggle]");
  var dropPanel = document.querySelector("[data-drop-panel]");

  if (drop && dropToggle && dropPanel) {
    var setDrop = function (open, moveFocus) {
      dropToggle.setAttribute("aria-expanded", String(open));
      dropPanel.hidden = !open;
      if (open && moveFocus) {
        var first = dropPanel.querySelector("a");
        if (first) first.focus();
      }
    };

    dropToggle.addEventListener("click", function (event) {
      event.stopPropagation();
      var open = dropToggle.getAttribute("aria-expanded") !== "true";
      setDrop(open, false);
    });

    dropToggle.addEventListener("keydown", function (event) {
      if (event.key === "ArrowDown") {
        event.preventDefault();
        setDrop(true, true);
      }
    });

    drop.addEventListener("focusout", function () {
      window.setTimeout(function () {
        if (!drop.contains(document.activeElement)) setDrop(false, false);
      }, 0);
    });

    dropPanel.addEventListener("click", function (event) {
      if (event.target.closest("a")) setDrop(false, false);
    });

    document.addEventListener("click", function (event) {
      if (!drop.contains(event.target)) setDrop(false, false);
    });

    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && dropToggle.getAttribute("aria-expanded") === "true") {
        setDrop(false, false);
        dropToggle.focus();
      }
    });
  }

  /* Mobile and tablet menu ------------------------------------------------ */
  var menuBtn = document.querySelector("[data-menu-btn]");
  var mobilePanel = document.querySelector("[data-mobile-panel]");

  if (menuBtn && mobilePanel && header) {
    var setMenu = function (open, returnFocus) {
      menuBtn.setAttribute("aria-expanded", String(open));
      menuBtn.setAttribute("aria-label", open ? "Close menu" : "Open menu");
      mobilePanel.hidden = !open;
      header.classList.toggle("is-open", open);

      if (open) {
        var first = mobilePanel.querySelector("a");
        if (first) first.focus();
      } else if (returnFocus) {
        menuBtn.focus();
      }
    };

    menuBtn.addEventListener("click", function (event) {
      event.stopPropagation();
      setMenu(menuBtn.getAttribute("aria-expanded") !== "true", false);
    });

    mobilePanel.addEventListener("click", function (event) {
      if (event.target.closest("a")) setMenu(false, false);
    });

    document.addEventListener("click", function (event) {
      if (menuBtn.getAttribute("aria-expanded") !== "true") return;
      if (header.contains(event.target)) return;
      setMenu(false, false);
    });

    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && menuBtn.getAttribute("aria-expanded") === "true") {
        setMenu(false, true);
      }
    });

    var wide = window.matchMedia("(min-width: 1025px)");
    var handleWide = function (event) {
      if (event.matches && menuBtn.getAttribute("aria-expanded") === "true") {
        setMenu(false, false);
      }
    };
    if (wide.addEventListener) wide.addEventListener("change", handleWide);
    else if (wide.addListener) wide.addListener(handleWide);
  }

  /* Hero film: poster first, motion only when allowed -------------------- */
  var video = document.querySelector("[data-hero-video]");
  var videoCtrl = document.querySelector("[data-video-ctrl]");
  var videoLabel = document.querySelector("[data-video-label]");
  var hero = document.querySelector(".hero");
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  if (video && videoCtrl && videoLabel && hero) {
    var setPaused = function (paused) {
      videoCtrl.setAttribute("data-paused", String(paused));
      videoCtrl.setAttribute("aria-label", paused ? "Play background film" : "Pause background film");
      videoLabel.textContent = paused ? "Play film" : "Pause film";
      hero.classList.toggle("is-still", paused);
    };

    var playFilm = function () {
      var request = video.play();
      if (request && typeof request.then === "function") {
        request
          .then(function () {
            setPaused(false);
          })
          .catch(function () {
            setPaused(true);
          });
      } else {
        setPaused(false);
      }
    };

    var pauseFilm = function () {
      video.pause();
      setPaused(true);
    };

    videoCtrl.addEventListener("click", function () {
      if (video.paused) playFilm();
      else pauseFilm();
    });

    video.addEventListener("playing", function () {
      setPaused(false);
    });

    video.addEventListener("pause", function () {
      setPaused(true);
    });

    var applyMotion = function () {
      if (reduceMotion.matches) pauseFilm();
      else playFilm();
    };

    if (reduceMotion.addEventListener) reduceMotion.addEventListener("change", applyMotion);
    else if (reduceMotion.addListener) reduceMotion.addListener(applyMotion);

    applyMotion();
  }

  /* FAQ disclosure ------------------------------------------------------- */
  var faqRows = Array.prototype.slice.call(document.querySelectorAll(".faq-row"));

  if (faqRows.length) {
    var setFaq = function (row, open) {
      var button = row.querySelector("[data-faq-btn]");
      var panel = row.querySelector(".faq-panel");
      var sign = row.querySelector(".faq-sign");
      if (!button || !panel) return;

      row.classList.toggle("is-open", open);
      button.setAttribute("aria-expanded", String(open));
      panel.setAttribute("aria-hidden", String(!open));
      if ("inert" in panel) panel.inert = !open;
      if (sign) sign.innerHTML = open ? "&minus;" : "+";
    };

    faqRows.forEach(function (row) {
      var button = row.querySelector("[data-faq-btn]");
      if (!button) return;

      setFaq(row, button.getAttribute("aria-expanded") === "true");

      button.addEventListener("click", function () {
        var willOpen = button.getAttribute("aria-expanded") !== "true";
        faqRows.forEach(function (other) {
          setFaq(other, willOpen && other === row);
        });
      });
    });
  }

  /* Scroll motion: one-shot reveals, gated behind html.motion ------------- */
  var motionRoot = document.documentElement;
  var revealTargets = Array.prototype.slice.call(document.querySelectorAll("[data-reveal]"));
  var motionTargets = revealTargets.concat(
    driftNodes
      .map(function (node) {
        return node.frame;
      })
      .filter(function (frame) {
        return !frame.hasAttribute("data-reveal");
      })
  );

  var staggerFor = function (el) {
    var parent = el.parentElement;
    if (!parent) return 0;

    var peers = Array.prototype.filter.call(parent.children, function (child) {
      return child.hasAttribute("data-reveal") || child.hasAttribute("data-drift");
    });
    var index = peers.indexOf(el);
    var step = parent.classList.contains("beat") ? 60 : 70;

    return Math.min(Math.max(index, 0), 2) * step;
  };

  var setMotion = function (on) {
    if (on && !motionPref.matches) {
      motionRoot.classList.add("motion");
    } else {
      motionRoot.classList.remove("motion");
      clearDrift();
    }
  };

  if (motionTargets.length && "IntersectionObserver" in window) {
    var reveal = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          entry.target.classList.add("is-in");
          reveal.unobserve(entry.target);
        });
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.12 }
    );

    motionTargets.forEach(function (el) {
      if (el.hasAttribute("data-reveal")) {
        el.style.setProperty("--reveal-delay", staggerFor(el) + "ms");
      }
      reveal.observe(el);
    });

    /* The gate is set only now, so a failed script never hides content. */
    setMotion(true);
    updateDrift();

    var onMotionPref = function () {
      setMotion(true);
      updateDrift();
    };

    if (motionPref.addEventListener) motionPref.addEventListener("change", onMotionPref);
    else if (motionPref.addListener) motionPref.addListener(onMotionPref);

    if (narrowPref.addEventListener) narrowPref.addEventListener("change", updateDrift);
    else if (narrowPref.addListener) narrowPref.addListener(updateDrift);
  } else {
    motionTargets.forEach(function (el) {
      el.classList.add("is-in");
    });
  }
})();
