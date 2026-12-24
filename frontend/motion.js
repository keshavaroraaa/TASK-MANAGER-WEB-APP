const boxes = [...document.querySelectorAll("#preview input")];
const arc = document.querySelector(".arc");
function showProgress() {
  const count = boxes.filter((box) => box.checked).length;
  document.querySelector(".dial output").textContent =
    count + " / " + boxes.length;
  arc.style.setProperty("--remaining", 1 - count / boxes.length);
}
boxes.forEach((box) => box.addEventListener("change", showProgress));
showProgress();

const art = document.querySelector(".art");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const tile = art.querySelector(".tile");
const cube = art.querySelector(".cube");
const sphere = art.querySelector(".sphere");
const orbit = art.querySelector(".orbit");

let frame;
function draw() {
  frame = null;
  const p = Math.min(1, Math.max(0, scrollY / innerHeight));
  tile.style.transform = `translateY(${p * 62}%) perspective(600px) rotateY(${-15 + p * 54}deg) rotateX(${12 - p * 34}deg) rotateZ(${11 - p * 40}deg)`;
  cube.style.transform = `translate(${-270 * p}%,${120 * p}%) rotate(${35 + p * 190}deg) scale(${1 + p * 0.5})`;
  sphere.style.transform = `translate(${350 * p}%,${-240 * p}%) scale(${1 + p * 0.65})`;
  orbit.style.transform = `translateY(${70 * p}%) rotate(${-32 + 95 * p}deg)`;
}
function onScroll() {
  if (!frame) frame = requestAnimationFrame(draw);
}
function setMotion() {
  if (reducedMotion.matches) {
    removeEventListener("scroll", onScroll);
    removeEventListener("resize", onScroll);
    cancelAnimationFrame(frame);
    frame = null;
    for (const item of art.children) item.style.removeProperty("transform");
    return;
  }
  addEventListener("scroll", onScroll, { passive: true });
  addEventListener("resize", onScroll);
  onScroll();
}
reducedMotion.addEventListener("change", setMotion);
setMotion();

if ("IntersectionObserver" in window) {
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) entry.target.classList.add("visible");
        else if (entry.boundingClientRect.top >= innerHeight)
          entry.target.classList.remove("visible");
      }
    },
    { rootMargin: "0px 0px -6% 0px" },
  );
  document
    .querySelectorAll("#preview > *, #preview label, .progress-scene > *")
    .forEach((item, index) => {
      const delay = item.matches("label")
        ? (index - 1) * 95
        : item.matches("aside, .progress-scene > :last-child")
          ? 120
          : 0;
      item.style.setProperty("--delay", delay + "ms");
      item.classList.add("reveal");
      observer.observe(item);
    });
}
