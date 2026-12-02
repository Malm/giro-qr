const button = document.querySelector("#copy-prompt");
const prompt = document.querySelector("#install-prompt");
const statusMessage = document.querySelector("#copy-status");

button.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(prompt.value.trim());
    statusMessage.textContent = "Kopierat! Klistra in prompten i din agent.";
  } catch {
    prompt.closest("details").open = true;
    prompt.focus();
    prompt.select();
    statusMessage.textContent = "Kopiera den markerade texten och klistra in den i din agent.";
  }
});

button.hidden = false;
