const firebaseConfig = { databaseURL:"https://fingerclass-34d34-default-rtdb.asia-southeast1.firebasedatabase.app" };
firebase.initializeApp(firebaseConfig);
const db = firebase.database();

let users={}, logs={}, subjects={}, subjectLogs={};

// --- AUTH ---
function checkAuth() {
    if(sessionStorage.getItem('attendance_auth') === 'true') document.getElementById('login-overlay').style.display = 'none';
}
function login() {
    const user = document.getElementById('admin-user').value;
    const pass = document.getElementById('admin-pass').value;
    db.ref('settings/admin').once('value', snap => {
        const admin = snap.val() || { user: 'sit', pass: '1111' };
        if(user === admin.user && pass === admin.pass) {
            sessionStorage.setItem('attendance_auth', 'true');
            document.getElementById('login-overlay').style.display = 'none';
        } else alert("Login Failed!");
    });
}
function logout() { sessionStorage.clear(); location.reload(); }

// --- UI ---
function switchTab(id,el){
    document.querySelectorAll('.tab-content').forEach(t=>t.classList.remove('active'));
    document.querySelectorAll('.nav-item').forEach(n=>n.classList.remove('active'));
    document.getElementById(id).classList.add('active');
    el.classList.add('active');
    document.getElementById('tab-title').innerText = el.innerText;
}
function showToast(msg){
    const t=document.getElementById('toast');
    t.innerText=msg; t.style.display='block';
    setTimeout(()=>t.style.display='none',3000);
}

// --- FIREBASE ---
db.ref('system/heartbeat').on('value', snap=>{
    const dot=document.getElementById('conn-dot');
    document.getElementById('conn-text').innerText = "DEVICE ONLINE";
    dot.className="dot online";
    clearTimeout(window.offT);
    window.offT=setTimeout(()=>{
        dot.className="dot"; document.getElementById('conn-text').innerText="OFFLINE";
        document.getElementById('lcd-text').innerText="OFFLINE";
    },15000);
});
db.ref('control_panel/status').on('value', snap=> document.getElementById('lcd-text').innerText = snap.val() || "READY" );
db.ref('users').on('value', snap=>{ users = snap.val()||{}; updateSummary(); });
db.ref('finger_log').on('value', snap=>{ logs = snap.val()||{}; renderLogs(); });
db.ref('subjects').on('value', snap=>{ subjects = snap.val()||{}; renderSubjects(); });
db.ref('subject_logs').on('value', snap=>{ subjectLogs = snap.val()||{}; updateSummary(); });

function renderLogs(){
    const tbody=document.getElementById('log-body'); tbody.innerHTML="";
    const dateF = document.getElementById('log-filter-date').value;
    const searchF = document.getElementById('log-search').value.toLowerCase();
    for(let id in logs){
        if((users[id] && users[id].toLowerCase().includes(searchF)) || id.includes(searchF)){
            for(let date in logs[id]){
                if(dateF && date !== dateF) continue;
                const l=logs[id][date];
                tbody.innerHTML += `<tr><td>${date}</td><td><b>#${id}</b></td><td>${users[id]||'Unknown'}</td><td>${l.check_in||'-'}</td><td>${l.check_out||'-'}</td><td style="color:${l.status==='LATE'?'orange':'green'}"><b>${l.status||'OK'}</b></td></tr>`;
            }
        }
    }
}

// --- SUBJECTS & SESSIONS ---
function addSubject() {
    const name = document.getElementById('sub-name').value;
    const room = document.getElementById('sub-room').value;
    const total = document.getElementById('sub-sessions').value;
    if(!name || !room) return alert("Fill Name and Room");
    const id = "SUB_" + Date.now();
    db.ref('subjects/'+id).set({ name: name, room: room, total: parseInt(total) || 14 });
}

function renderSubjects() {
    const list = document.getElementById('subject-list');
    const impSel = document.getElementById('import-subject-id');
    const classSel = document.getElementById('filter-classroom');
    const subRepSel = document.getElementById('filter-subject-report');
    list.innerHTML = "";
    impSel.innerHTML = subRepSel.innerHTML = "<option value=''>-- Select Subject --</option>";
    let rooms = new Set();
    
    for(let id in subjects) {
        list.innerHTML += `<div class="subject-card"><h4>${subjects[id].name}</h4><p>Room: ${subjects[id].room}</p><button class="btn-del" style="color:red;border:none;background:none;cursor:pointer" onclick="deleteSubject('${id}')"><i class="fas fa-trash"></i></button></div>`;
        impSel.innerHTML += `<option value="${id}">${subjects[id].name} (${subjects[id].room})</option>`;
        subRepSel.innerHTML += `<option value="${id}">${subjects[id].name}</option>`;
        rooms.add(subjects[id].room);
    }
    
    const currentClass = classSel.value;
    classSel.innerHTML = "<option value=''>-- Select Classroom --</option>";
    rooms.forEach(room => classSel.innerHTML += `<option value="${room}">${room}</option>`);
    classSel.value = currentClass;
}

function deleteSubject(id) {
    if(confirm("Are you sure you want to delete this subject and all its data?")) {
        db.ref('subjects/'+id).remove();
        db.ref('subject_logs/'+id).remove();
        showToast("Subject Deleted");
    }
}

function deleteSession(subId, date) {
    if(confirm(`Are you sure you want to remove the session for ${date}? This cannot be undone.`)) {
        db.ref(`subject_logs/${subId}/${date}`).remove();
        showToast("Session Removed");
    }
}

function mapLogsToSubject() {
    const date = document.getElementById('import-date').value;
    const subId = document.getElementById('import-subject-id').value;
    if(!date || !subId) return alert("Select Date and Subject");
    for(let uid in logs) {
        if(logs[uid][date]) db.ref(`subject_logs/${subId}/${date}/${uid}`).set(logs[uid][date]);
    }
    showToast("Mapping Success!");
}

// --- REPORTS LOGIC ---
function toggleReportFilters() {
    const mode = document.getElementById('report-mode').value;
    document.getElementById('filter-classroom').style.display = mode === 'classroom' ? 'block' : 'none';
    document.getElementById('filter-subject-report').style.display = mode === 'subject' ? 'block' : 'none';
    updateSummary();
}

function updateSummary(){
    const container = document.getElementById('classroom-reports-container');
    const mode = document.getElementById('report-mode').value;
    container.innerHTML = "";

    let subList = [];
    if(mode === 'classroom') {
        const room = document.getElementById('filter-classroom').value;
        if(!room) return;
        for(let id in subjects) if(subjects[id].room === room) subList.push(id);
    } else {
        const subId = document.getElementById('filter-subject-report').value;
        if(subId) subList.push(subId);
    }

    subList.forEach(subId => {
        const sub = subjects[subId];
        const sLogs = subjectLogs[subId] || {};
        const dates = Object.keys(sLogs).sort();

        let tableHtml = `<div class="subject-header"><span>Subject: ${sub.name} (Room: ${sub.room})</span><span>Target: ${sub.total} Sessions</span></div>`;
        tableHtml += `<div style="overflow-x:auto;"><table class="matrix-table" id="table-${subId}"><thead><tr><th>ID</th><th>Name</th>`;
        
        dates.forEach(d => {
            tableHtml += `<th class="matrix-cell">
                <div class="session-header">
                    <span>${d.split('-').slice(1).join('/')}</span>
                    <i class="fas fa-times-circle btn-del-session" title="Delete Session" onclick="deleteSession('${subId}','${d}')"></i>
                </div>
            </th>`;
        });
        tableHtml += `<th>Present</th><th>Late</th><th>Absent</th><th>Result</th></tr></thead><tbody>`;

        for(let uid in users) {
            let attended = 0, late = 0;
            let row = `<tr><td><b>#${uid}</b></td><td>${users[uid]}</td>`;
            dates.forEach(d => {
                const log = sLogs[d] && sLogs[d][uid];
                if(log) {
                    attended++;
                    if(log.status === "LATE") { late++; row += `<td class="matrix-cell cell-red">LATE</td>`; }
                    else row += `<td class="matrix-cell cell-ok">OK</td>`;
                } else row += `<td class="matrix-cell cell-red">ABSENT</td>`;
            });

            let absent = sub.total - attended; if(absent < 0) absent = 0;
            const failed = (absent >= 4 || late >= 4);
            row += `<td>${attended}</td><td>${late}</td><td>${absent}</td>`;
            row += `<td><b style="color:${failed?'red':'green'}">${failed ? 'NOT ELIGIBLE' : 'ELIGIBLE'}</b></td></tr>`;
            tableHtml += row;
        }
        tableHtml += `</tbody></table></div>`;
        container.innerHTML += tableHtml;
    });
}

// --- EXPORT TOOLS ---
function exportExcel() {
    let wb = XLSX.utils.book_new();
    const tables = document.querySelectorAll(".matrix-table");
    if(tables.length === 0) return alert("No data to export");
    tables.forEach((table, index) => {
        let ws = XLSX.utils.table_to_sheet(table);
        XLSX.utils.book_append_sheet(wb, ws, "Report_" + (index + 1));
    });
    XLSX.writeFile(wb, `Academic_Report.xlsx`);
}

function exportPDF() {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF('l', 'mm', 'a4');
    let y = 15;
    document.querySelectorAll(".matrix-table").forEach((table, index) => {
        doc.autoTable({ html: table, startY: y + 10, theme: 'grid', styles: {fontSize: 7} });
        y = doc.lastAutoTable.finalY + 10;
        if(y > 180) { doc.addPage(); y = 15; }
    });
    doc.save("Academic_Report.pdf");
}

// --- COMMANDS & SETTINGS ---
function sendCmd(type){
    let payload={ command: type, timestamp: Date.now() };
    if(type==='enroll' || type==='change'){ 
        payload.command = "enroll";
        payload.target_id=parseInt(document.getElementById(type==='enroll'?'reg-id':'chg-id').value); 
        payload.target_name=users[payload.target_id] || document.getElementById('reg-name').value; 
    }
    else if(type==='delete'){ payload.target_id=parseInt(document.getElementById('del-id').value); }
    if(!payload.target_id) return alert("Enter ID");
    db.ref('control_panel').set(payload); showToast("Command Sent");
}

function saveSettings(){
    db.ref('settings').update({ 
        late_threshold: parseInt(document.getElementById('t-late').value.replace(":","")),
        checkout_threshold: parseInt(document.getElementById('t-out').value.replace(":",""))
    });
    db.ref('control_panel/command').set('sync_time');
    showToast("Settings Synced");
}

function updateAdminAuth() {
    const u = document.getElementById('new-admin-user').value;
    const p = document.getElementById('new-admin-pass').value;
    if(u && p) { db.ref('settings/admin').update({user:u, pass:p}); showToast("Admin Updated"); }
}