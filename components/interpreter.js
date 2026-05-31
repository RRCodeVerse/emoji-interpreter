export function setInterpreterLoading(elements, isLoading) {
  elements.resultBlock.classList.toggle("is-loading", isLoading);
  elements.thinkingIndicator.hidden = !isLoading;
}

export function setInterpreterError(elements, message) {
  elements.errorBox.hidden = !message;
  elements.errorBox.textContent = message || "";
}
