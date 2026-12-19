(() => {
  const card = document.getElementById('case');
  const options = [...card.querySelectorAll('input[type=radio]')];
  const button = card.querySelector('button');
  const details = card.querySelector('details');
  const verdict = details.querySelector('.verdict');
  const heading = verdict.textContent;
  for (const option of options) option.disabled = false;
  button.disabled = !options.some(option => option.checked);
  card.addEventListener('change', () => {
    button.disabled = false;
    details.open = false;
    verdict.textContent = heading;
    details.classList.remove('correct');
  });
  button.addEventListener('click', () => {
    const answer = options.find(option => option.checked);
    if (!answer) return;
    const correct = answer.value === card.dataset.answer;
    verdict.textContent = (correct ? 'Correct. ' : 'Review the explanation. ') + heading;
    details.classList.toggle('correct', correct);
    details.open = true;
    verdict.focus();
  });
})();
