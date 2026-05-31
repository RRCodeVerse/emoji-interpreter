export function setAnalyzerLoading(elements, isLoading) {
  elements.analyzerPanel.classList.toggle("is-loading", isLoading);
  elements.analyzerThinking.hidden = !isLoading;
}

export function setAnalyzerError(elements, message) {
  elements.analyzerError.hidden = !message;
  elements.analyzerError.textContent = message || "";
}
