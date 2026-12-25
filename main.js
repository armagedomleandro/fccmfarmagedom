document.querySelector('#login-form').addEventListener('submit', (event) => {
  event.preventDefault();
  document.querySelector('#notice').textContent = 'O acesso será liberado quando a autenticação estiver configurada.';
});
