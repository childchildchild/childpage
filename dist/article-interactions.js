(() => {
  const materialId = document.body.dataset.materialId;
  if (!materialId) return;
  for (const section of document.querySelectorAll('.article-interaction[data-block-id]')) {
    const blockId = section.dataset.blockId;
    const quiz = section.dataset.interaction === 'quiz';
    const options = [...section.querySelectorAll('[data-option-id]')];
    const feedback = section.querySelector('.article-interaction-feedback');
    const explanation = section.querySelector('.article-interaction-explanation');
    const key = `childpage:answer:${materialId}:${blockId}`;
    let selected;
    try { selected = localStorage.getItem(key); }
    catch { feedback.textContent = 'Для ответа разрешите сохранение данных в браузере.'; options.forEach(option => option.disabled = true); continue; }
    const showQuiz = choice => {
      const correct = section.dataset.correctOptionId;
      options.forEach(option => { option.disabled = true; option.setAttribute('aria-pressed', String(option.dataset.optionId === choice)); });
      const answer = options.find(option => option.dataset.optionId === correct)?.querySelector('span')?.textContent || '';
      feedback.textContent = choice === correct ? 'Верно! Хорошая работа.' : `Почти! Правильный ответ: ${answer}.`;
      explanation.hidden = false;
    };
    const showPoll = results => {
      options.forEach(option => {
        const votes = results.options?.[option.dataset.optionId] || 0;
        const share = results.total ? Math.round(votes / results.total * 100) : 0;
        option.style.setProperty('--vote-share', `${share}%`);
        option.querySelector('.article-interaction-percent').textContent = `${share} %`;
        option.disabled = true;
        option.setAttribute('aria-pressed', String(option.dataset.optionId === selected));
      });
      feedback.textContent = `Ответили: ${results.total.toLocaleString('ru-RU')}`;
      section.classList.add('has-results');
    };
    if (selected) {
      if (quiz) showQuiz(selected);
      else fetch(`/api/admin?action=interaction-results&id=${encodeURIComponent(materialId)}&blockId=${encodeURIComponent(blockId)}`)
        .then(response => { if (!response.ok) throw new Error(); return response.json(); })
        .then(showPoll).catch(() => { options.forEach(option => option.disabled = true); feedback.textContent = 'Результаты временно недоступны.'; });
      continue;
    }
    let pending = false;
    for (const option of options) option.addEventListener('click', async () => {
      if (pending) return;
      pending = true;
      options.forEach(button => button.disabled = true);
      feedback.textContent = 'Сохраняю ответ…';
      try {
        const response = await fetch('/api/admin?action=track', {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:materialId,metric:quiz?'quizAnswers':'pollAnswers',blockId,optionId:option.dataset.optionId})});
        if (!response.ok) throw new Error();
        const data = await response.json();
        selected = option.dataset.optionId;
        try { localStorage.setItem(key, selected); }
        catch { feedback.textContent = 'Ответ учтён, но браузер не сохранил ваш выбор.'; options.forEach(button => button.disabled = true); return; }
        if (quiz) showQuiz(selected);
        else showPoll(data.results);
      } catch {
        feedback.textContent = 'Ответ не сохранился. Попробуйте ещё раз.';
        options.forEach(button => button.disabled = false);
      } finally { pending = false; }
    });
  }
})();
