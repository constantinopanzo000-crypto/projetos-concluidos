// ELEMENTOS DO DOM - NAV E TELAS
const navItems = {
    dashboard: document.getElementById('nav-dashboard'),
    agenda: document.getElementById('nav-agenda'),
    subjects: document.getElementById('nav-subjects'),
    studyZone: document.getElementById('nav-study-zone'),
    history: document.getElementById('nav-history'),
    settings: document.getElementById('nav-settings')
};

const views = {
    dashboard: document.getElementById('view-dashboard'),
    agenda: document.getElementById('view-agenda'),
    subjects: document.getElementById('view-subjects'),
    studyZone: document.getElementById('view-study-zone'),
    history: document.getElementById('view-history'),
    settings: document.getElementById('view-settings')
};

const headerTitle = document.getElementById('header-title');
const headerSubtitle = document.getElementById('header-subtitle');

// ELEMENTOS DE AUTENTICAÇÃO
const authContainer = document.getElementById('auth-container');
const mainApp = document.getElementById('main-app');
const loginForm = document.getElementById('login-form');
const registerForm = document.getElementById('register-form');
const goToRegister = document.getElementById('go-to-register');
const goToLogin = document.getElementById('go-to-login');
const btnLogout = document.getElementById('btn-logout');
const loggedUsernameDisplay = document.getElementById('logged-username');

// ELEMENTOS DO DIÁLOGO CUSTOMIZADO
const customDialog = document.getElementById('custom-dialog');
const dialogMessage = document.getElementById('dialog-message');
const btnDialogOk = document.getElementById('btn-dialog-ok');
const dialogIcon = document.getElementById('dialog-icon');

// ELEMENTOS DE DISCIPLINAS
const subjectForm = document.getElementById('subject-form');
const subjectsDisplayGrid = document.getElementById('subjects-display-grid');
const studySubjectSelect = document.getElementById('study-subject');

// ELEMENTOS DE CONFIGURAÇÃO E PERSONALIZAÇÃO
const settingsForm = document.getElementById('settings-form');
const setTheme = document.getElementById('set-theme');
const setAccentColor = document.getElementById('set-accent-color');
const setFont = document.getElementById('set-font');
const setRadius = document.getElementById('set-radius');
const btnResetData = document.getElementById('btn-reset-data');

// ELEMENTOS DO CRONÓMETRO POMODORO
const pomoTimeDisplay = document.getElementById('pomo-time');
const pomoStartBtn = document.getElementById('pomo-start');
const pomoPauseBtn = document.getElementById('pomo-pause');
const pomoResetBtn = document.getElementById('pomo-reset');
const pomoModeWork = document.getElementById('pomo-mode-work');
const pomoModeBreak = document.getElementById('pomo-mode-break');

// OUTROS ELEMENTOS DO DOM
const openModalBtn = document.getElementById('open-modal-btn');
const closeModalBtn = document.getElementById('close-modal-btn');
const modal = document.getElementById('study-modal');
const studyForm = document.getElementById('study-form');

const pendingSection = document.getElementById('pending-section');
const completedSection = document.getElementById('completed-section');
const agendaTimelineList = document.getElementById('agenda-timeline-list');
const historyLogList = document.getElementById('history-log-list');

const searchInput = document.getElementById('search-input');
const searchResultsList = document.getElementById('search-results-list');
const notebookArea = document.getElementById('notebook-area');

// ESTADO GLOBAL DO BANCO DE DADOS (LOCALSTORAGE) - EXCLUSIVO MINDSET
let users = JSON.parse(localStorage.getItem('mindset_users')) || [];
let currentUser = JSON.parse(localStorage.getItem('mindset_logged_in')) || null;
let allStudies = JSON.parse(localStorage.getItem('mindset_data_global')) || [];
let allSubjects = JSON.parse(localStorage.getItem('mindset_subjects_global')) || [];

// ESTADO DO TIMEOUT DO POMODORO
let pomodoroInterval = null;
let pomodoroTimeLeft = 1500; // 25 minutos em segundos
let pomodoroCurrentMode = 'work'; // 'work' ou 'break'

// INSTÂNCIAS DOS GRÁFICOS
let weeklyChartInstance = null;
let subjectsChartInstance = null;


// =======================================================
// 0. SISTEMA DE NOTIFICAÇÕES DESKTOP
// =======================================================
function solicitarPermissaoNotificacao() {
    if ("Notification" in window && Notification.permission !== "granted" && Notification.permission !== "denied") {
        Notification.requestPermission();
    }
}

function notificarUsuario(titulo, mensagem) {
    // Exibe o diálogo interno (fallback)
    mostrarDialogo(mensagem, 'info');

    // Dispara a notificação nativa do sistema operativo
    if ("Notification" in window && Notification.permission === "granted") {
        new Notification(`Mindset | ${titulo}`, {
            body: mensagem,
        });
    }
}

// Verifica a agenda a cada 1 minuto
setInterval(() => {
    if (!currentUser) return;
    
    const agora = new Date();
    let houveAlteracao = false;
    
    allStudies.forEach(study => {
        if (study.status === 'pending' && study.date) {
            const dataEstudo = new Date(study.date);
            const diffMinutos = (dataEstudo - agora) / (1000 * 60);
            
            // Se faltarem 5 minutos ou menos e ainda não foi notificado
            if (diffMinutos > 0 && diffMinutos <= 5 && !study.notified) {
                notificarUsuario('Atenção à Agenda!', `A tua sessão de ${study.subject} (${study.title}) começa em menos de 5 minutos!`);
                study.notified = true; 
                houveAlteracao = true;
            }
        }
    });

    if (houveAlteracao) {
        localStorage.setItem('mindset_data_global', JSON.stringify(allStudies));
    }
}, 60000);


// =======================================================
// 1. DIÁLOGO CUSTOMIZADO (SUBSTITUTO DO ALERT)
// =======================================================
function mostrarDialogo(mensagem, tipo = 'info') {
    dialogMessage.textContent = mensagem;
    
    if (tipo === 'erro') {
        dialogIcon.className = "fas fa-times-circle";
        dialogIcon.style.color = "#e74c3c";
    } else if (tipo === 'sucesso') {
        dialogIcon.className = "fas fa-check-circle";
        dialogIcon.style.color = "var(--color-success)";
    } else {
        dialogIcon.className = "fas fa-exclamation-circle";
        dialogIcon.style.color = "var(--color-primary)";
    }
    
    customDialog.classList.add('active');
}

btnDialogOk.addEventListener('click', () => {
    customDialog.classList.remove('active');
});

// =======================================================
// 2. SISTEMA DE AUTENTICAÇÃO E VALIDAÇÃO DE SESSÃO
// =======================================================
goToRegister.addEventListener('click', (e) => { e.preventDefault(); loginForm.style.display = 'none'; registerForm.style.display = 'block'; });
goToLogin.addEventListener('click', (e) => { e.preventDefault(); registerForm.style.display = 'none'; loginForm.style.display = 'block'; });

registerForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const username = document.getElementById('reg-username').value.trim().toLowerCase();
    const password = document.getElementById('reg-password').value;

    if (password.length < 4) { 
        mostrarDialogo('A palavra-passe deve ter pelo menos 4 caracteres!', 'erro'); 
        return; 
    }
    if (users.some(u => u.username === username)) { 
        mostrarDialogo('Este nome de utilizador já está registado!', 'erro'); 
        return; 
    }

    users.push({ id: Date.now(), username, password });
    localStorage.setItem('mindset_users', JSON.stringify(users));
    
    mostrarDialogo('Conta criada com sucesso! Já podes iniciar sessão.', 'sucesso');
    registerForm.reset();
    registerForm.style.display = 'none';
    loginForm.style.display = 'block';
});

loginForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const username = document.getElementById('login-username').value.trim().toLowerCase();
    const password = document.getElementById('login-password').value;

    const user = users.find(u => u.username === username && u.password === password);

    if (user) {
        currentUser = user;
        localStorage.setItem('mindset_logged_in', JSON.stringify(currentUser));
        inicializarDisciplinasPadrao();
        checkAuth();
    } else {
        mostrarDialogo('Nome de utilizador ou palavra-passe incorretos!', 'erro');
    }
});

btnLogout.addEventListener('click', () => {
    currentUser = null;
    localStorage.removeItem('mindset_logged_in');
    resetPomodoro();
    checkAuth();
});

function checkAuth() {
    if (currentUser && currentUser.username) {
        authContainer.style.display = 'none';
        mainApp.style.display = 'flex';
        loggedUsernameDisplay.textContent = currentUser.username.toUpperCase();
        notebookArea.value = localStorage.getItem(`mindset_notebook_${currentUser.id}`) || '';
        aplicarPreferenciasUsuario();
        solicitarPermissaoNotificacao(); 
        switchView('dashboard');
    } else {
        currentUser = null;
        localStorage.removeItem('mindset_logged_in');
        mainApp.style.display = 'none';
        authContainer.style.display = 'flex';
        loginForm.reset();
        
        document.body.classList.remove('dark-theme');
        document.documentElement.style.setProperty('--color-primary', '#00bcd4');
        document.documentElement.style.setProperty('--border-radius-custom', '8px');
        document.body.style.fontFamily = "'Inter', sans-serif";
    }
}

function inicializarDisciplinasPadrao() {
    let userSubjects = allSubjects.filter(s => s.userId === currentUser.id);
    if (userSubjects.length === 0) {
        const padrao = [
            { id: Date.now() + 1, userId: currentUser.id, name: 'Matemática', color: 'var(--color-primary)', favorite: false },
            { id: Date.now() + 2, userId: currentUser.id, name: 'Programação', color: '#2ecc71', favorite: true },
            { id: Date.now() + 3, userId: currentUser.id, name: 'Inglês', color: '#9b59b6', favorite: false },
            { id: Date.now() + 4, userId: currentUser.id, name: 'Outros', color: '#f1c40f', favorite: false }
        ];
        allSubjects.push(...padrao);
        localStorage.setItem('mindset_subjects_global', JSON.stringify(allSubjects));
    }
}

// =======================================================
// 3. CONTROLO SPA (SINGLE PAGE APPLICATION)
// =======================================================
function switchView(targetView) {
    Object.keys(views).forEach(key => {
        views[key].style.display = 'none';
        navItems[key].classList.remove('active');
    });

    if(targetView === 'dashboard') views.dashboard.style.display = 'grid';
    else views[targetView].style.display = 'block';
    
    navItems[targetView].classList.add('active');

    const headersConfig = {
        dashboard: { title: `Olá, ${currentUser ? currentUser.username : 'Estudante'}!`, sub: "Pronto para focar nos estudos hoje?" },
        agenda: { title: "A Minha Agenda", sub: "Organização e consistência no teu tempo." },
        subjects: { title: "Disciplinas", sub: "Gere, favorita e personaliza as tuas áreas de foco." },
        studyZone: { title: "Espaço de Estudo", sub: "Pesquisa matérias, faz anotações e usa o Pomodoro." },
        history: { title: "Histórico Concluído", sub: "Olha para trás e vê o teu progresso!" },
        settings: { title: "Configurações", sub: "Personaliza a tua experiência visual no sistema." }
    };

    headerTitle.textContent = headersConfig[targetView].title;
    headerSubtitle.textContent = headersConfig[targetView].sub;

    renderAll();
}

Object.keys(navItems).forEach(key => {
    navItems[key].addEventListener('click', (e) => {
        e.preventDefault();
        switchView(key);
    });
});

openModalBtn.addEventListener('click', () => modal.classList.add('active'));
closeModalBtn.addEventListener('click', () => modal.classList.remove('active'));
window.addEventListener('click', (e) => { 
    if (e.target === modal) modal.classList.remove('active'); 
    if (e.target === customDialog) customDialog.classList.remove('active'); 
});

function formatarData(dataString) {
    const data = new Date(dataString);
    return data.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}

notebookArea.addEventListener('input', (e) => {
    if(currentUser) {
        localStorage.setItem(`mindset_notebook_${currentUser.id}`, e.target.value);
    }
});

// =======================================================
// 4. DINÂMICA DE DISCIPLINAS
// =======================================================
subjectForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!currentUser) return;

    const nameInput = document.getElementById('new-subject-name');
    const colorInput = document.getElementById('new-subject-color');
    const name = nameInput.value.trim();

    let userSubjects = allSubjects.filter(s => s.userId === currentUser.id);
    if (userSubjects.some(s => s.name.toLowerCase() === name.toLowerCase())) {
        mostrarDialogo('Já tens uma disciplina com esse nome!', 'erro');
        return;
    }

    allSubjects.push({ id: Date.now(), userId: currentUser.id, name, color: colorInput.value, favorite: false });
    localStorage.setItem('mindset_subjects_global', JSON.stringify(allSubjects));
    nameInput.value = '';
    renderAll();
    mostrarDialogo('Disciplina adicionada com sucesso!', 'sucesso');
});

window.toggleFavoriteSubject = function(id) {
    allSubjects = allSubjects.map(s => { if (s.id === id) s.favorite = !s.favorite; return s; });
    localStorage.setItem('mindset_subjects_global', JSON.stringify(allSubjects));
    renderAll();
};

window.deleteSubject = function(id, name) {
    const temEstudos = allStudies.some(study => study.userId === currentUser.id && study.subject === name);
    if (temEstudos) {
        mostrarDialogo('Não podes eliminar esta disciplina porque existem tarefas agendadas para ela!', 'erro');
        return;
    }
    allSubjects = allSubjects.filter(s => s.id !== id);
    localStorage.setItem('mindset_subjects_global', JSON.stringify(allSubjects));
    renderAll();
};

function atualizarSelectDisciplinas(userSubjects) {
    studySubjectSelect.innerHTML = '';
    userSubjects.forEach(subject => {
        const option = document.createElement('option');
        option.value = subject.name;
        option.textContent = subject.name;
        studySubjectSelect.appendChild(option);
    });
}

// =======================================================
// 5. LÓGICA DE PERSONALIZAÇÃO E CONFIGURAÇÃO
// =======================================================
function aplicarPreferenciasUsuario() {
    if (!currentUser) return;

    const config = JSON.parse(localStorage.getItem(`mindset_settings_${currentUser.id}`)) || {
        theme: 'light',
        accent: '#00bcd4',
        font: "'Inter', sans-serif",
        radius: '8px'
    };

    setTheme.value = config.theme;
    setAccentColor.value = config.accent;
    setFont.value = config.font;
    setRadius.value = config.radius;

    if (config.theme === 'dark') {
        document.body.classList.add('dark-theme');
    } else {
        document.body.classList.remove('dark-theme');
    }

    document.documentElement.style.setProperty('--color-primary', config.accent);
    document.documentElement.style.setProperty('--border-radius-custom', config.radius);
    document.body.style.fontFamily = config.font;
}

settingsForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!currentUser) return;

    const novasPreferencias = {
        theme: setTheme.value,
        accent: setAccentColor.value,
        font: setFont.value,
        radius: setRadius.value
    };

    localStorage.setItem(`mindset_settings_${currentUser.id}`, JSON.stringify(novasPreferencias));
    aplicarPreferenciasUsuario();
    renderAll();
    mostrarDialogo('Preferências de ambiente aplicadas e guardadas!', 'sucesso');
});

btnResetData.addEventListener('click', () => {
    if (!currentUser) return;
    
    if (confirm('Tens a certeza absoluta que queres eliminar TODOS os teus estudos agendados? Esta ação não pode ser desfeita.')) {
        allStudies = allStudies.filter(study => study.userId !== currentUser.id);
        localStorage.setItem('mindset_data_global', JSON.stringify(allStudies));
        renderAll();
        mostrarDialogo('Todos os teus planos de estudo foram apagados.', 'sucesso');
    }
});

// =======================================================
// 6. MOTOR DO TEMPORIZADOR POMODORO (COM NOTIFICAÇÕES)
// =======================================================
function atualizarDisplayPomodoro() {
    const minutos = Math.floor(pomodoroTimeLeft / 60);
    const segundos = pomodoroTimeLeft % 60;
    pomoTimeDisplay.textContent = `${minutos.toString().padStart(2, '0')}:${segundos.toString().padStart(2, '0')}`;
}

function startPomodoro() {
    if (pomodoroInterval) return;

    pomoStartBtn.style.display = 'none';
    pomoPauseBtn.style.display = 'inline-flex';

    pomodoroInterval = setInterval(() => {
        if (pomodoroTimeLeft > 0) {
            pomodoroTimeLeft--;
            atualizarDisplayPomodoro();
        } else {
            clearInterval(pomodoroInterval);
            pomodoroInterval = null;
            
            if (pomodoroCurrentMode === 'work') {
                notificarUsuario('Pomodoro Concluído!', 'Excelente trabalho! Hora de uma pausa curta.');
                switchPomodoroMode('break');
            } else {
                notificarUsuario('Pausa Terminada!', 'A pausa terminou! Vamos voltar ao foco?');
                switchPomodoroMode('work');
            }
        }
    }, 1000);
}

function pausePomodoro() {
    clearInterval(pomodoroInterval);
    pomodoroInterval = null;
    pomoPauseBtn.style.display = 'none';
    pomoStartBtn.style.display = 'inline-flex';
}

function resetPomodoro() {
    pausePomodoro();
    pomodoroTimeLeft = pomodoroCurrentMode === 'work' ? 1500 : 300;
    atualizarDisplayPomodoro();
}

function switchPomodoroMode(mode) {
    pomodoroCurrentMode = mode;
    pomoModeWork.classList.remove('active');
    pomoModeBreak.classList.remove('active');

    if (mode === 'work') {
        pomoModeWork.classList.add('active');
        pomodoroTimeLeft = 1500;
    } else {
        pomoModeBreak.classList.add('active');
        pomodoroTimeLeft = 300;
    }
    resetPomodoro();
}

pomoStartBtn.addEventListener('click', startPomodoro);
pomoPauseBtn.addEventListener('click', pausePomodoro);
pomoResetBtn.addEventListener('click', resetPomodoro);
pomoModeWork.addEventListener('click', () => switchPomodoroMode('work'));
pomoModeBreak.addEventListener('click', () => switchPomodoroMode('break'));

// =======================================================
// 7. RENDERIZADOR LOCAL DOS GRÁFICOS (OFFLINE)
// =======================================================
function renderizarGraficosDashboard() {
    const canvasBarras = document.getElementById('weeklyHoursChart');
    const canvasRosca = document.getElementById('subjectsProgressChart');
    
    if (!canvasBarras || !canvasRosca || typeof Chart === 'undefined') return;

    const estiloComputado = getComputedStyle(document.body);
    const corPrimaria = estiloComputado.getPropertyValue('--color-primary').trim() || '#00bcd4';
    const corSucesso = estiloComputado.getPropertyValue('--color-success').trim() || '#2ecc71';
    const corTextoMuted = estiloComputado.getPropertyValue('--text-muted').trim() || '#8a94a6';

    if (weeklyChartInstance) weeklyChartInstance.destroy();
    weeklyChartInstance = new Chart(canvasBarras, {
        type: 'bar',
        data: {
            labels: ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'],
            datasets: [{
                label: 'Horas Estudadas',
                data: [2.5, 4, 1.5, 3, 5, 2, 0],
                backgroundColor: corPrimaria,
                borderRadius: 6,
                borderSkipped: false,
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
                x: { grid: { display: false }, ticks: { color: corTextoMuted, font: { family: 'Inter', size: 11 } } },
                y: { grid: { color: 'rgba(128, 128, 128, 0.05)' }, ticks: { color: corTextoMuted, font: { family: 'Inter', size: 11 } } }
            }
        }
    });

    if (subjectsChartInstance) subjectsChartInstance.destroy();
    subjectsChartInstance = new Chart(canvasRosca, {
        type: 'doughnut',
        data: {
            labels: ['Matemática', 'Programação', 'Física', 'Design'],
            datasets: [{
                data: [40, 75, 20, 90],
                backgroundColor: [corPrimaria, corSucesso, '#f39c12', '#9b59b6'],
                borderWidth: 0
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    position: 'right',
                    labels: { color: corTextoMuted, boxWidth: 10, font: { family: 'Inter', size: 12 } }
                }
            },
            cutout: '78%'
        }
    });
}

// =======================================================
// 8. RENDERIZAÇÃO E FILTRAGEM UNIFICADA
// =======================================================
function renderAll() {
    if (!currentUser) return;

    let userStudies = allStudies.filter(study => study.userId === currentUser.id);
    let userSubjects = allSubjects.filter(s => s.userId === currentUser.id);

    userSubjects.sort((a, b) => (b.favorite - a.favorite) || a.name.localeCompare(b.name));
    userStudies.sort((a, b) => new Date(a.date) - new Date(b.date));

    atualizarSelectDisciplinas(userSubjects);

    const counts = {};
    userSubjects.forEach(s => counts[s.name] = 0);

    pendingSection.innerHTML = '<h2><i class="far fa-clock"></i> Próximos Estudos</h2>';
    completedSection.innerHTML = '<h2><i class="fas fa-check-circle"></i> Já Estudado (Hoje)</h2>';
    agendaTimelineList.innerHTML = '';
    historyLogList.innerHTML = '';
    subjectsDisplayGrid.innerHTML = '';

    if (userSubjects.length === 0) {
        subjectsDisplayGrid.innerHTML = '<div class="empty-text">Não tens nenhuma disciplina registada.</div>';
    }

    userSubjects.forEach(subject => {
        const subCard = document.createElement('div');
        subCard.className = `subject-card ${subject.favorite ? 'favorite-highlight' : ''}`;
        subCard.style.borderTop = `3px solid ${subject.color}`;
        subCard.innerHTML = `
            <div class="subject-header">
                <h3>${subject.name}</h3>
                <span id="dynamic-count-${subject.id}" class="subject-count">0 tarefas</span>
            </div>
            <div class="subject-card-actions">
                <button class="btn-fav ${subject.favorite ? 'is-favorite' : ''}" onclick="toggleFavoriteSubject(${subject.id})">
                    <i class="${subject.favorite ? 'fas' : 'far'} fa-star"></i>
                </button>
                <button class="btn-delete" onclick="deleteSubject(${subject.id}, '${subject.name}')">
                    <i class="far fa-trash-alt"></i>
                </button>
            </div>
        `;
        subjectsDisplayGrid.appendChild(subCard);
    });

    if(userStudies.length === 0) {
        agendaTimelineList.innerHTML = '<div class="empty-text">Nenhum estudo agendado nesta conta.</div>';
        historyLogList.innerHTML = '<div class="empty-text">Nenhum histórico disponível.</div>';
    }

    userStudies.forEach(study => {
        if (counts[study.subject] !== undefined) counts[study.subject]++;

        const subjectMeta = userSubjects.find(s => s.name === study.subject);
        const currentSubjectColor = subjectMeta ? subjectMeta.color : 'var(--color-primary)';

        const card = document.createElement('div');
        card.className = `study-card ${study.status}`;
        
        if (study.status === 'pending') {
            card.innerHTML = `
                <div class="card-header-row">
                    <span class="card-badge" style="background-color: ${currentSubjectColor}20; color: ${currentSubjectColor}; border: 1px solid ${currentSubjectColor}40;">${study.subject}</span>
                    <div class="card-actions">
                        <button class="btn-done" onclick="toggleStatus(${study.id})" title="Concluir"><i class="far fa-check-circle"></i></button>
                        <button class="btn-delete" onclick="deleteStudy(${study.id})"><i class="far fa-trash-alt"></i></button>
                    </div>
                </div>
                <h3>${study.title}</h3>
                <div class="card-meta"><span><i class="far fa-calendar"></i> ${formatarData(study.date)}</span><span><i class="fas fa-hourglass-half"></i> ${study.duration}</span></div>
            `;
            pendingSection.appendChild(card);
        } else {
            card.innerHTML = `
                <div class="card-header-row">
                    <span class="card-badge" style="background-color: ${currentSubjectColor}20; color: ${currentSubjectColor}; border: 1px solid ${currentSubjectColor}40;">${study.subject}</span>
                    <div class="card-actions">
                        <button class="btn-delete" onclick="deleteStudy(${study.id})"><i class="far fa-trash-alt"></i></button>
                    </div>
                </div>
                <h3>${study.title}</h3>
                <div class="card-meta"><span><i class="fas fa-check"></i> Concluído</span></div>
            `;
            completedSection.appendChild(card);
        }

        const agendaItem = document.createElement('div');
        agendaItem.className = `agenda-item ${study.status}`;
        agendaItem.innerHTML = `
            <div class="agenda-time"><i class="far fa-clock"></i> ${formatarData(study.date)}</div>
            <div class="agenda-info"><span class="subject-tag" style="background: ${currentSubjectColor};">${study.subject}</span><h3>${study.title}</h3></div>
            <div class="agenda-duration"><i class="fas fa-hourglass-half"></i> ${study.duration}</div>
        `;
        agendaTimelineList.appendChild(agendaItem);

        if(study.status === 'completed') {
            const historyItem = document.createElement('div');
            historyItem.className = 'study-card completed';
            historyItem.innerHTML = `
                <div class="card-header-row">
                    <span class="card-badge" style="background-color: ${currentSubjectColor}20; color: ${currentSubjectColor}; border: 1px solid ${currentSubjectColor}40;">${study.subject}</span>
                    <span style="color: var(--color-success); font-size: 13px;"><i class="fas fa-check-double"></i> Arquivado</span>
                </div>
                <h3>${study.title}</h3>
            `;
            historyLogList.appendChild(historyItem);
        }
    });

    userSubjects.forEach(subject => {
        const counterEl = document.getElementById(`dynamic-count-${subject.id}`);
        if (counterEl) counterEl.textContent = `${counts[subject.name] || 0} agendadas`;
    });

    if (historyLogList.innerHTML === '') historyLogList.innerHTML = '<div class="empty-text">Ainda não concluíste nenhuma tarefa hoje.</div>';

    filtrarEstudosNoEspaco(userStudies, userSubjects, searchInput.value);
    localStorage.setItem('mindset_data_global', JSON.stringify(allStudies));

    renderizarGraficosDashboard();
}

function filtrarEstudosNoEspaco(estudosDoUsuario, userSubjects, termo) {
    searchResultsList.innerHTML = '';
    const termoLimpo = termo.toLowerCase().trim();

    const filtrados = estudosDoUsuario.filter(study => 
        study.title.toLowerCase().includes(termoLimpo) || study.subject.toLowerCase().includes(termoLimpo)
    );

    if(filtrados.length === 0) {
        searchResultsList.innerHTML = '<div class="empty-text">Nenhuma matéria encontrada.</div>';
        return;
    }

    filtrados.forEach(study => {
        const subjectMeta = userSubjects.find(s => s.name === study.subject);
        const currentSubjectColor = subjectMeta ? subjectMeta.color : 'var(--color-primary)';

        const item = document.createElement('div');
        item.className = `study-card ${study.status}`;
        item.innerHTML = `
            <div class="card-header-row">
                <span class="card-badge" style="background-color: ${currentSubjectColor}20; color: ${currentSubjectColor}; border: 1px solid ${currentSubjectColor}40;">${study.subject}</span>
                <span style="font-size: 12px; color: var(--text-muted)">${study.status === 'pending' ? 'Pendente' : 'Concluído'}</span>
            </div>
            <h3>${study.title}</h3>
        `;
        searchResultsList.appendChild(item);
    });
}

searchInput.addEventListener('input', () => {
    let userStudies = allStudies.filter(study => study.userId === currentUser.id);
    let userSubjects = allSubjects.filter(s => s.userId === currentUser.id);
    filtrarEstudosNoEspaco(userStudies, userSubjects, searchInput.value);
});

// =======================================================
// 9. OPERAÇÕES DE AGENDAMENTO (C.R.U.D)
// =======================================================
studyForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!currentUser) return;

    allStudies.push({
        id: Date.now(),
        userId: currentUser.id,
        title: document.getElementById('study-title').value,
        subject: document.getElementById('study-subject').value,
        date: document.getElementById('study-date').value,
        duration: document.getElementById('study-duration').value,
        status: 'pending',
        notified: false 
    });
    
    renderAll();
    studyForm.reset();
    modal.classList.remove('active');
});

window.toggleStatus = function(id) {
    allStudies = allStudies.map(s => { if(s.id === id) s.status = 'completed'; return s; });
    renderAll();
};

window.deleteStudy = function(id) {
    allStudies = allStudies.filter(s => s.id !== id);
    renderAll();
};

// =======================================================
// 10. INICIALIZAÇÃO DE FLUXO SEGURA
// =======================================================
if (currentUser && currentUser.username) {
    inicializarDisciplinasPadrao();
} else {
    currentUser = null;
}

checkAuth();