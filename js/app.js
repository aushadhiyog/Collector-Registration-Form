// ==========================================
// CONFIGURATION
// ==========================================
const CONFIG = {
    // ⬇️ APNA SUPABASE URL AUR KEY YAHAN DALO
    supabaseUrl: 'https://yswvzollytzwfrzqodbp.supabase.co',
    supabaseKey: 'sb_publishable_GIPtWEENHlqjTmFWs5MDBA_xxD4QHqs'
};
const TELEGRAM_PDF_ENDPOINT = `${CONFIG.supabaseUrl}/functions/v1/registration-pdf`;

// ==========================================
// REGISTRATION STORAGE — via the Aushadhi Yog Supabase project
// ==========================================
const REGISTRATION_ENDPOINT = `${CONFIG.supabaseUrl}/functions/v1/registration-submit`;
const REQUEST_KEY_SESSION_KEY = 'aushadiyog_collector_registration_request_v1';
let pendingRegistrationKey = null;

function getPendingRegistrationKey() {
    if (pendingRegistrationKey) return pendingRegistrationKey;
    try { pendingRegistrationKey = sessionStorage.getItem(REQUEST_KEY_SESSION_KEY); } catch (_) {}
    if (!pendingRegistrationKey) {
        pendingRegistrationKey = crypto.randomUUID();
        try { sessionStorage.setItem(REQUEST_KEY_SESSION_KEY, pendingRegistrationKey); } catch (_) {}
    }
    return pendingRegistrationKey;
}

function clearPendingRegistrationKey() {
    pendingRegistrationKey = null;
    try { sessionStorage.removeItem(REQUEST_KEY_SESSION_KEY); } catch (_) {}
}

const registrationFormForIdempotency = document.getElementById('registrationForm');
if (registrationFormForIdempotency) {
    ['input', 'change'].forEach((eventName) => registrationFormForIdempotency.addEventListener(eventName, () => {
        if (pendingRegistrationKey) clearPendingRegistrationKey();
    }));
}

async function registerSubmission(source, payload) {
    const response = await fetch(REGISTRATION_ENDPOINT, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            apikey: CONFIG.supabaseKey,
            Authorization: `Bearer ${CONFIG.supabaseKey}`
        },
        body: JSON.stringify({ requestKey: getPendingRegistrationKey(), source, payload }),
        signal: AbortSignal.timeout(30000)
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || result.registered !== true || !result.registrationId || !result.payload) {
        throw new Error(result.error || `Registration failed (${response.status}). Please retry.`);
    }
    return result;
}

function showSubmissionStatus(message, type = 'info') {
    const anchor = document.getElementById('reviewPanel');
    if (!anchor) return;
    let status = document.getElementById('submissionStatus');
    if (!status) {
        status = document.createElement('div');
        status.id = 'submissionStatus';
        status.setAttribute('role', 'status');
        status.setAttribute('aria-live', 'polite');
        status.style.cssText = 'margin:1rem 0;padding:1rem 1.1rem;border-radius:.65rem;font-weight:600;line-height:1.5;';
        anchor.insertAdjacentElement('afterend', status);
    }
    status.replaceChildren(document.createTextNode(message));
    status.style.background = type === 'success' ? '#ecfdf5' : type === 'error' ? '#fef2f2' : '#eff6ff';
    status.style.border = `1px solid ${type === 'success' ? '#86efac' : type === 'error' ? '#fca5a5' : '#93c5fd'}`;
    status.style.color = type === 'success' ? '#166534' : type === 'error' ? '#991b1b' : '#1e40af';
    if (type === 'success') {
        const newButton = document.createElement('button');
        newButton.type = 'button';
        newButton.textContent = currentLang === 'hi' ? 'नया पंजीकरण शुरू करें' : 'Start a new registration';
        newButton.style.cssText = 'display:block;margin-top:.75rem;padding:.55rem .9rem;border:0;border-radius:.45rem;background:#166534;color:#fff;font-weight:700;cursor:pointer;';
        newButton.addEventListener('click', () => window.location.reload());
        status.appendChild(document.createElement('br'));
        status.appendChild(newButton);
    }
}

// ==========================================
// AUTO-SAVE TO localStorage
// ==========================================
const DRAFT_KEY = 'aushadhiyog_draft';

function saveDraft() {
    try {
        const form = document.getElementById('registrationForm');
        if (!form) return;
        const data = {};
        form.querySelectorAll('input:not([type=file]):not([type=checkbox]), select, textarea').forEach(el => {
            if (el.name) data[el.name] = el.value;
        });
        form.querySelectorAll('input[type=checkbox]').forEach(el => {
            if (el.name) data[el.name] = el.checked;
        });
        data['__step'] = currentStep;
        if (photoDataUrl) data['__photo'] = photoDataUrl;
        localStorage.setItem(DRAFT_KEY, JSON.stringify(data));
    } catch(e) {}
}

function loadDraft() {
    try {
        const raw = localStorage.getItem(DRAFT_KEY);
        if (!raw) return;
        const data = JSON.parse(raw);
        const form = document.getElementById('registrationForm');
        if (!form) return;
        form.querySelectorAll('input:not([type=file]):not([type=checkbox]), select, textarea').forEach(el => {
            if (el.name && data[el.name] !== undefined) el.value = data[el.name];
        });
        form.querySelectorAll('input[type=checkbox]').forEach(el => {
            if (el.name && data[el.name] !== undefined) el.checked = data[el.name];
        });
        if (data['__photo']) {
            photoDataUrl = data['__photo'];
            const preview = document.getElementById('photoPreview');
            const previewBox = document.getElementById('photoPreviewBox');
            const uploadArea = document.getElementById('photoUploadArea');
            if (preview && previewBox && uploadArea) {
                preview.src = photoDataUrl;
                previewBox.style.display = 'block';
                uploadArea.style.display = 'none';
            }
        }
        // Restore district dropdown
        const stateVal = data['state'];
        if (stateVal && typeof populateDistricts === 'function') {
            populateDistricts(stateVal);
            setTimeout(() => {
                const distEl = document.querySelector('select[name="district"]');
                if (distEl && data['district']) distEl.value = data['district'];
            }, 50);
        }
        // Restore SHG name visibility
        const shgSel = document.querySelector('select[name="shgMember"]');
        if (shgSel) {
            const shgGroup = document.getElementById('shgNameGroup');
            if (shgGroup) shgGroup.style.display = shgSel.value === 'हाँ' ? 'block' : 'none';
        }
        // Restore prevExp visibility
        const prevSel = document.querySelector('select[name="previousMedicinal"]');
        if (prevSel) {
            const prevBox = document.getElementById('prevExpDetails');
            if (prevBox) prevBox.style.display = prevSel.value === 'हाँ' ? 'block' : 'none';
        }
        showNotification(formText('📝 ड्राफ्ट पुनर्स्थापित किया गया', '📝 Draft restored'), 'info');
    } catch(e) {}
}

function clearDraft() {
    try { localStorage.removeItem(DRAFT_KEY); } catch(e) {}
}

// ==========================================
// GLOBAL VARIABLES
// ==========================================
let currentStep = 1;
const totalSteps = 4;
let photoDataUrl = null;
// Track which steps user has visited — red dot only shows after interaction
const stepTouched = { 1: false, 2: false, 3: false, 4: false };

function formText(hindi, english) {
    const lang = typeof window !== 'undefined' && window.currentLang ? window.currentLang : (typeof currentLang !== 'undefined' ? currentLang : 'hi');
    return lang === 'hi' ? hindi : english;
}

// ==========================================
// INITIALIZATION
// ==========================================
document.addEventListener('DOMContentLoaded', function() {
    initializeForm();
    initializePhotoUpload();
    initializeTitleCase();
    initializeInlineValidation();

    const form = document.getElementById('registrationForm');
    form.addEventListener('change', function() {
        checkAllStepsDots();
    });
    form.addEventListener('input', function() {
        checkAllStepsDots();
    });
});

// ==========================================
// PHOTO UPLOAD
// ==========================================
function initializePhotoUpload() {
    const area = document.getElementById('photoUploadArea');
    const input = document.getElementById('photoInput');
    area.addEventListener('click', () => input.click());
    input.addEventListener('change', function() {
        const file = this.files[0];
        if (!file) return;
        if (file.size > 500 * 1024) {
            showNotification(formText('फोटो का आकार 500KB से अधिक नहीं होना चाहिए', 'Photo size must not exceed 500KB'), 'error');
            this.value = '';
            return;
        }
        const reader = new FileReader();
        reader.onload = function(e) {
            photoDataUrl = e.target.result;
            document.getElementById('photoPreview').src = photoDataUrl;
            document.getElementById('photoPreviewBox').style.display = 'block';
            document.getElementById('photoUploadArea').style.display = 'none';
            checkAllStepsDots();
        };
        reader.readAsDataURL(file);
    });
}

function clearPhoto() {
    photoDataUrl = null;
    document.getElementById('photoInput').value = '';
    document.getElementById('photoPreviewBox').style.display = 'none';
    document.getElementById('photoUploadArea').style.display = 'block';
    checkAllStepsDots();
}

// ==========================================
// DOB → AUTO AGE
// ==========================================
function initializeDOBAutoAge() {
    const dobInput = document.querySelector('input[name="dob"]');
    const ageInput = document.querySelector('input[name="age"]');
    if (dobInput && ageInput) {
        dobInput.addEventListener('change', function() {
            const dob = new Date(this.value);
            const today = new Date();
            let age = today.getFullYear() - dob.getFullYear();
            const m = today.getMonth() - dob.getMonth();
            if (m < 0 || (m === 0 && today.getDate() < dob.getDate())) age--;
            ageInput.value = age > 0 ? age : '';
        });
    }
}

// ==========================================
// PREV EXP TOGGLE
// ==========================================
function initializePrevExpToggle() {
    const sel = document.querySelector('select[name="previousMedicinal"]');
    if (sel) {
        sel.addEventListener('change', function() {
            const box = document.getElementById('prevExpDetails');
            if (box) box.style.display = this.value === 'हाँ' ? 'block' : 'none';
        });
    }
}

// ==========================================
// TITLE CASE — auto-capitalize on blur
// ==========================================
function toTitleCase(str) {
    return str.replace(/\S+/g, function(word) {
        return word.charAt(0).toUpperCase() + word.slice(1);
    });
}

function initializeTitleCase() {
    // Static inputs
    document.querySelectorAll('input[type="text"], textarea').forEach(function(el) {
        el.addEventListener('blur', function() {
            if (this.value.trim()) this.value = toTitleCase(this.value);
        });
    });
    // Dynamic inputs (crop entries added later)
    document.getElementById('registrationForm').addEventListener('blur', function(e) {
        const el = e.target;
        if ((el.tagName === 'INPUT' && el.type === 'text') || el.tagName === 'TEXTAREA') {
            if (el.value.trim()) el.value = toTitleCase(el.value);
        }
    }, true);
}

// ==========================================
// INLINE BLUR VALIDATION
// ==========================================
function initializeInlineValidation() {
    const form = document.getElementById('registrationForm');

    // Validate a single field on blur
    function validateField(el) {
        if (!el.hasAttribute('required')) return;
        let invalid = false;
        if (el.type === 'checkbox') {
            invalid = !el.checked;
        } else {
            invalid = !el.value.trim();
        }
        // Pattern check
        if (!invalid && el.pattern) {
            const re = new RegExp('^(?:' + el.pattern + ')$');
            if (!re.test(el.value.trim())) invalid = true;
        }

        if (invalid) {
            el.classList.add('border-red-500');
            el.style.boxShadow = '0 0 0 3px rgba(239,68,68,.15)';
            // Show inline error message
            let errEl = el.parentElement.querySelector('.inline-err');
            if (!errEl) {
                errEl = document.createElement('span');
                errEl.className = 'inline-err';
                errEl.style.cssText = 'display:block;font-size:.72rem;color:#dc2626;margin-top:.28rem;font-weight:600;';
                el.parentElement.appendChild(errEl);
            }
            if (el.pattern && el.value.trim()) {
                errEl.textContent = el.name === 'phone' ? formText('10 अंकों का सही मोबाइल नंबर दर्ज करें', 'Valid 10-digit number required') :
                                    el.name === 'pincode' ? formText('6 अंकों का सही पिन कोड दर्ज करें', 'Valid 6-digit pin code required') : formText('अमान्य प्रारूप', 'Invalid format');
            } else {
                errEl.textContent = currentLang === 'hi' ? 'यह फील्ड आवश्यक है' : 'This field is required';
            }
        } else {
            el.classList.remove('border-red-500');
            el.style.boxShadow = '';
            const errEl = el.parentElement.querySelector('.inline-err');
            if (errEl) errEl.remove();
        }
    }

    // Delegate blur events
    form.addEventListener('blur', function(e) {
        const el = e.target;
        if ((el.tagName === 'INPUT' || el.tagName === 'SELECT' || el.tagName === 'TEXTAREA') && stepTouched[currentStep]) {
            validateField(el);
        }
    }, true);

    // Clear error on input/change
    form.addEventListener('input', function(e) {
        const el = e.target;
        if (el.classList.contains('border-red-500') && el.value.trim()) {
            el.classList.remove('border-red-500');
            el.style.boxShadow = '';
            const errEl = el.parentElement.querySelector('.inline-err');
            if (errEl) errEl.remove();
        }
    });
}
function initializeForm() {
    document.getElementById('nextBtn').addEventListener('click', () => {
        stepTouched[currentStep] = true;
        checkStepCompleteness(currentStep);
        if (currentStep < totalSteps) { currentStep++; updateFormDisplay(); }
    });

    document.getElementById('prevBtn').addEventListener('click', () => {
        stepTouched[currentStep] = true;
        checkStepCompleteness(currentStep);
        if (currentStep > 1) { currentStep--; updateFormDisplay(); }
    });

    document.getElementById('registrationForm').addEventListener('submit', handleFormSubmit);
    updateFormDisplay();
}

function updateFormDisplay() {
    // Only toggle form-step divs with data-step 1–4 (not reviewStep)
    document.querySelectorAll('.form-step[data-step]').forEach((step) => {
        const s = parseInt(step.getAttribute('data-step'));
        if (s <= totalSteps) step.classList.toggle('active', s === currentStep);
    });

    document.querySelectorAll('.step-indicator').forEach((indicator, index) => {
        const stepNum = index + 1;
        if (stepNum < currentStep) {
            indicator.classList.add('completed');
            indicator.classList.remove('active');
        } else if (stepNum === currentStep) {
            indicator.classList.add('active');
            indicator.classList.remove('completed');
        } else {
            indicator.classList.remove('active', 'completed');
        }
    });

    document.querySelectorAll('.progress-line').forEach((line, index) => {
        line.classList.toggle('active', index < currentStep - 1);
    });

    document.getElementById('prevBtn').style.display = currentStep === 1 ? 'none' : 'block';
    document.getElementById('nextBtn').style.display = currentStep === totalSteps ? 'none' : 'block';
    document.getElementById('submitBtn').style.display = currentStep === totalSteps ? 'block' : 'none';
    // downloadPdfBtn is hidden in the nav bar — it lives in the review screen now
    document.getElementById('downloadPdfBtn').style.display = 'none';

    // Update progress % indicator
    updateProgressPercent();

    window.scrollTo({ top: 0, behavior: 'smooth' });
    setTimeout(checkAllStepsDots, 50);
}

// ==========================================
// REVIEW MODE — opens after Submit click
// ==========================================
function openReviewMode() {
    // Validate first
    if (!validateAllSteps()) {
        showNotification(formText('कृपया सभी टैब के * आवश्यक फ़ील्ड भरें', 'Please complete all required (*) fields in every step'), 'error');
        for (let i = 1; i <= totalSteps; i++) {
            const stepEl = document.querySelector(`.form-step[data-step="${i}"]`);
            const inputs = stepEl.querySelectorAll('input[required], select[required], textarea[required]');
            let incomplete = false;
            inputs.forEach(inp => {
                if (inp.type === 'checkbox') { if (!inp.checked) incomplete = true; return; }
                if (!inp.value.trim()) incomplete = true;
            });
            if (i === 4 && !photoDataUrl) incomplete = true;
            if (incomplete) { currentStep = i; updateFormDisplay(); break; }
        }
        return;
    }
    if (!photoDataUrl) {
        showNotification(formText('कृपया पासपोर्ट आकार का फोटो अपलोड करें', 'Please upload a passport-size photo'), 'error');
        return;
    }

    // Hide all regular form steps + nav
    document.querySelectorAll('.form-step[data-step]').forEach(s => { s.classList.remove('active'); s.style.display = 'none'; });
    document.getElementById('reviewStep').style.display = 'block';
    document.getElementById('prevBtn').style.display = 'none';
    document.getElementById('nextBtn').style.display = 'none';
    document.getElementById('submitBtn').style.display = 'none';
    document.getElementById('downloadPdfBtn').style.display = 'none';

    // Populate review panel
    populateReviewPanel();
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

function exitReviewMode() {
    // Hide review step, restore step 4
    document.getElementById('reviewStep').style.display = 'none';
    document.querySelectorAll('.form-step[data-step]').forEach(s => { s.style.display = ''; });
    currentStep = totalSteps;
    updateFormDisplay();
}

async function confirmAndSubmit() {
    const btn = document.getElementById('confirmRegBtn');
    if (!btn || btn.disabled) return;
    const isHindi = currentLang === 'hi';
    const text = (en, hi) => isHindi ? hi : en;
    let stage = 'registration';
    let farmerId = '';
    btn.disabled = true;
    btn.innerHTML = `<span class="animate-spin inline-block mr-2">⏳</span> ${text('Saving registration…', 'पंजीकरण सुरक्षित हो रहा है…')}`;
    try {
        showSubmissionStatus(text('Step 1 of 3: Saving registration securely…', 'चरण 1/3: पंजीकरण सुरक्षित किया जा रहा है…'), 'info');
        const submitted = await registerSubmission('collector', collectFormData());
        farmerId = submitted.registrationId;
        const formData = { ...submitted.payload, farmerId, regNumber: submitted.registrationId };

        // Show Farmer ID on the strip (if user comes back to step 1)
        const idDisplay = document.getElementById('farmerIdDisplay');
        if (idDisplay) idDisplay.textContent = farmerId;

        stage = 'pdf';
        showSubmissionStatus(text(`Registration ${farmerId} saved. Step 2 of 3: Preparing the PDF…`, `पंजीकरण ${farmerId} सुरक्षित है। चरण 2/3: PDF तैयार हो रही है…`), 'info');
        btn.innerHTML = `<span class="animate-spin inline-block mr-2">⏳</span> ${text('Preparing PDF…', 'PDF तैयार हो रही है…')}`;
        const pdfBlob = await generatePDF(formData);

        stage = 'telegram';
        showSubmissionStatus(text(`Registration ${farmerId} saved. Step 3 of 3: Sending PDF to Telegram…`, `पंजीकरण ${farmerId} सुरक्षित है। चरण 3/3: Telegram पर PDF भेजी जा रही है…`), 'info');
        btn.innerHTML = `<span class="animate-spin inline-block mr-2">⏳</span> ${text('Sending to Telegram…', 'Telegram पर भेजा जा रहा है…')}`;
        const delivery = await sendPDFToTelegram(pdfBlob, formData);
        clearPendingRegistrationKey();
        try { localStorage.removeItem(DRAFT_KEY); } catch (_) {}
        const messageRef = delivery.message_id ? ` Telegram message ID: ${delivery.message_id}.` : '';
        showSubmissionStatus(text(`✅ Registration ${farmerId} was saved and Telegram confirmed receipt of the PDF.${messageRef}`, `✅ पंजीकरण ${farmerId} सुरक्षित हुआ और Telegram ने PDF प्राप्त होने की पुष्टि की।${messageRef ? ` Telegram message ID: ${delivery.message_id}.` : ''}`), 'success');
        btn.disabled = true;
        btn.textContent = text('✅ Sent to Telegram', '✅ Telegram पर भेज दिया गया');
    } catch (error) {
        console.error('Submission error:', error);
        const detail = error?.message || 'Unknown error';
        const timedOut = error?.name === 'TimeoutError' || error?.name === 'AbortError';
        let message;
        if (!farmerId) {
            message = text(`❌ Registration could not be confirmed: ${detail}. Your request key is retained; retry without changing the form.`, `❌ पंजीकरण की पुष्टि नहीं हुई: ${detail}। अनुरोध सुरक्षित है; फॉर्म बदले बिना फिर कोशिश करें।`);
        } else if (stage === 'pdf') {
            message = text(`⚠️ Registration ${farmerId} is saved, but PDF preparation failed: ${detail}. Retry with the same form; the same ID will be reused.`, `⚠️ पंजीकरण ${farmerId} सुरक्षित है, लेकिन PDF नहीं बन पाई: ${detail}। उसी फॉर्म से फिर कोशिश करें; वही ID रहेगी।`);
        } else if (timedOut) {
            message = text(`⚠️ Registration ${farmerId} is saved, but Telegram did not confirm delivery before timeout. Check the group before retrying to avoid a duplicate PDF.`, `⚠️ पंजीकरण ${farmerId} सुरक्षित है, लेकिन समय पर Telegram की पुष्टि नहीं मिली। डुप्लीकेट से बचने के लिए फिर कोशिश से पहले ग्रुप जांचें।`);
        } else {
            message = text(`⚠️ Registration ${farmerId} is saved, but Telegram delivery failed: ${detail}. Keep the form unchanged and retry; the same ID will be reused.`, `⚠️ पंजीकरण ${farmerId} सुरक्षित है, लेकिन Telegram पर PDF नहीं भेजी गई: ${detail}। फॉर्म बदले बिना फिर कोशिश करें; वही ID रहेगी।`);
        }
        showSubmissionStatus(message, 'error');
        btn.disabled = false;
        btn.textContent = text('↻ Retry submission', '↻ फिर से भेजें');
    }
}

// ==========================================
// PROGRESS PERCENTAGE INDICATOR
// ==========================================
function updateProgressPercent() {
    const pct = Math.round(((currentStep - 1) / totalSteps) * 100);
    const bar = document.getElementById('progressFillBar');
    const txt = document.getElementById('progressPercentText');
    if (bar) bar.style.width = pct + '%';
    if (txt) txt.textContent = formText(`${pct}% पूर्ण`, `${pct}% complete`);
}

document.addEventListener('collector-language-changed', function() {
    updateProgressPercent();
    if (document.getElementById('reviewStep')?.style.display === 'block') populateReviewPanel();
});

// ==========================================
// REVIEW PANEL POPULATION
// ==========================================
function populateReviewPanel() {
    const panel = document.getElementById('reviewPanel');
    if (!panel) return;
    const fd = collectFormData();
    const esc = (v) => String(v ?? '').replace(/[&<>"']/g, m => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
    const row = (lbl, val) => `<tr><td style="padding:5px 8px;font-weight:600;color:#3A342C;font-size:.78rem;white-space:nowrap;">${esc(lbl)}</td><td style="padding:5px 8px;font-size:.78rem;color:#181511;">${esc(val || '—')}</td></tr>`;
    const sec = (title) => `<tr><td colspan="2" style="padding:6px 8px;font-weight:700;font-size:.72rem;letter-spacing:.06em;text-transform:uppercase;color:#fff;background:#1B3A1A;">${esc(title)}</td></tr>`;
    const hi = (typeof window !== 'undefined' && window.currentLang ? window.currentLang : currentLang) === 'hi';
    const L = hi ? {
        product:'उत्पाद', name:'नाम', father:'पिता/पति', ageGender:'आयु / लिंग', mobile:'मोबाइल', villagePanchayat:'ग्राम / पंचायत', blockDistrictState:'प्रखंड / जिला / राज्य', category:'श्रेणी', family:'परिवार के सदस्य', livelihood:'मुख्य आजीविका', shg:'स्वयं सहायता समूह सदस्य', natural:'प्राकृतिक पौधों का संग्रह', area:'संग्रह क्षेत्र', parts:'उत्पाद के भाग', quantity:'अनुमानित मात्रा / मौसम', buyer:'वर्तमान खरीदार', processing:'सफाई / सुखाना / छंटाई', support:'अनुरोधित सहयोग', other:'अन्य सहयोग', declaration:'घोषणा', accepted:'स्वीकृत', notAccepted:'स्वीकृत नहीं', sections:['1. संग्रहकर्ता का व्यक्तिगत विवरण','2. सामाजिक एवं आर्थिक विवरण','3. प्राकृतिक उत्पाद संग्रह','4. सहयोग एवं सत्यापन']
    } : {
        product:'Product', name:'Name', father:'Father/Husband', ageGender:'Age / Gender', mobile:'Mobile', villagePanchayat:'Village / Panchayat', blockDistrictState:'Block / District / State', category:'Category', family:'Family Members', livelihood:'Main Livelihood', shg:'Self-Help Group Member', natural:'Natural Plant Collection', area:'Collection Area', parts:'Product Parts', quantity:'Estimated Quantity / Season', buyer:'Current Buyer', processing:'Cleaning / Drying / Sorting', support:'Requested Support', other:'Other Support', declaration:'Declaration', accepted:'Accepted', notAccepted:'Not accepted', sections:['1. Collector Personal Details','2. Social & Economic Details','3. Natural Product Collection','4. Support & Verification']
    };
    const products = fd.products.filter(p => p.name || p.type || p.season || p.quantity).map((p, i) => row(`${L.product} ${i + 1}`, `${p.name} | ${p.type} | ${p.season} | ${p.form} | ${p.quantity} kg`)).join('');
    panel.innerHTML = `<table style="width:100%;border-collapse:collapse;">${sec(L.sections[0])}${row(L.name, fd.fullName)}${row(L.father, fd.fatherName)}${row(L.ageGender, fd.age + ' / ' + fd.gender)}${row(L.mobile, fd.phone)}${row(L.villagePanchayat, fd.village + ' / ' + fd.panchayat)}${row(L.blockDistrictState, fd.block + ' / ' + fd.district + ' / ' + fd.state)}${sec(L.sections[1])}${row(L.category, fd.socialCategory)}${row(L.family, fd.familyMembers)}${row(L.livelihood, fd.livelihood)}${row(L.shg, fd.shgMember)}${sec(L.sections[2])}${row(L.natural, fd.collectNatural)}${row(L.area, fd.collectionArea)}${products}${row(L.parts, fd.productParts.join(', '))}${row(L.quantity, fd.estimatedQuantity + ' / ' + fd.collectionSeason)}${row(L.buyer, fd.currentBuyer)}${row(L.processing, fd.processingAbility)}${sec(L.sections[3])}${row(L.support, fd.support.join(', '))}${row(L.other, fd.assistanceOther)}${row(L.declaration, fd.termsAccepted ? L.accepted : L.notAccepted)}</table>`;
}

// ==========================================
// STEP COMPLETENESS CHECK → RED DOT
// Only shows after user has touched that step
// ==========================================
function checkStepCompleteness(stepNum) {
    const stepEl = document.querySelector(`.form-step[data-step="${stepNum}"]`);
    const wrapper = document.getElementById(`sw-${stepNum}`);
    if (!stepEl || !wrapper) return;

    // Don't show red dot until user has interacted with this step
    if (!stepTouched[stepNum]) {
        wrapper.querySelector('.step-dot').style.display = 'none';
        return;
    }

    const inputs = stepEl.querySelectorAll('input[required], select[required], textarea[required]');
    let hasEmpty = false;
    inputs.forEach(inp => {
        if (inp.type === 'checkbox') { if (!inp.checked) hasEmpty = true; return; }
        if (!inp.value.trim()) hasEmpty = true;
    });
    if (stepNum === 4 && !photoDataUrl) hasEmpty = true;

    wrapper.querySelector('.step-dot').style.display = hasEmpty ? 'block' : 'none';
}

function checkAllStepsDots() {
    // Mark current step as touched when user types/changes anything
    stepTouched[currentStep] = true;
    for (let i = 1; i <= totalSteps; i++) checkStepCompleteness(i);
}

// ==========================================
// VALIDATE ALL STEPS FOR SUBMIT
// ==========================================
function validateAllSteps() {
    let allValid = true;
    // Mark all steps touched on submit
    for (let i = 1; i <= totalSteps; i++) stepTouched[i] = true;

    for (let stepNum = 1; stepNum <= totalSteps; stepNum++) {
        const stepEl = document.querySelector(`.form-step[data-step="${stepNum}"]`);
        if (!stepEl) continue;
        const inputs = stepEl.querySelectorAll('input[required], select[required], textarea[required]');
        inputs.forEach(inp => {
            if (inp.type === 'checkbox') { if (!inp.checked) allValid = false; return; }
            if (!inp.value.trim()) {
                allValid = false;
                inp.classList.add('border-red-500');
            } else {
                inp.classList.remove('border-red-500');
            }
        });
        if (stepNum === 4 && !photoDataUrl) allValid = false;
    }
    checkAllStepsDots();
    return allValid;
}

// ==========================================
// CROP MANAGEMENT
// ==========================================
function initializeCropManagement() {
    document.getElementById('addCropBtn').addEventListener('click', () => {
        const cropEntry = document.createElement('div');
        cropEntry.className = 'crop-entry bg-gray-50 rounded-xl p-4 mb-4';
        cropEntry.innerHTML = `
            <button type="button" class="remove-crop" onclick="this.parentElement.remove(); checkAllStepsDots();">×</button>
            <div class="grid md:grid-cols-3 gap-4">
                <div class="form-group" style="margin-bottom:0;">
                    <label class="form-label">फसल का नाम *</label>
                    <input type="text" name="cropName[]" required class="form-input" placeholder="जैसे: अश्वगंधा">
                </div>
                <div class="form-group" style="margin-bottom:0;">
                    <label class="form-label">बुवाई माह *</label>
                    <select name="cropSowing[]" required class="form-input">
                        <option value="">माह चुनें</option>
                        <option value="जनवरी">जनवरी / January</option>
                        <option value="फरवरी">फरवरी / February</option>
                        <option value="मार्च">मार्च / March</option>
                        <option value="अप्रैल">अप्रैल / April</option>
                        <option value="मई">मई / May</option>
                        <option value="जून">जून / June</option>
                        <option value="जुलाई">जुलाई / July</option>
                        <option value="अगस्त">अगस्त / August</option>
                        <option value="सितंबर">सितंबर / September</option>
                        <option value="अक्टूबर">अक्टूबर / October</option>
                        <option value="नवंबर">नवंबर / November</option>
                        <option value="दिसंबर">दिसंबर / December</option>
                    </select>
                </div>
                <div class="form-group" style="margin-bottom:0;">
                    <label class="form-label">कटाई माह *</label>
                    <select name="cropHarvest[]" required class="form-input">
                        <option value="">माह चुनें</option>
                        <option value="जनवरी">जनवरी / January</option>
                        <option value="फरवरी">फरवरी / February</option>
                        <option value="मार्च">मार्च / March</option>
                        <option value="अप्रैल">अप्रैल / April</option>
                        <option value="मई">मई / May</option>
                        <option value="जून">जून / June</option>
                        <option value="जुलाई">जुलाई / July</option>
                        <option value="अगस्त">अगस्त / August</option>
                        <option value="सितंबर">सितंबर / September</option>
                        <option value="अक्टूबर">अक्टूबर / October</option>
                        <option value="नवंबर">नवंबर / November</option>
                        <option value="दिसंबर">दिसंबर / December</option>
                    </select>
                </div>
            </div>
        `;
        document.getElementById('cropsContainer').appendChild(cropEntry);
    });
}

// ==========================================
// COLLECT FORM DATA
// ==========================================
function collectFormData() {
    const form = document.getElementById('registrationForm');
    const formData = new FormData(form);
    const names = formData.getAll('productName[]');
    const types = formData.getAll('productType[]');
    const seasons = formData.getAll('productSeason[]');
    const forms = formData.getAll('productForm[]');
    const quantities = formData.getAll('productQuantity[]');
    const products = names.map((name, i) => ({ name: name || '', type: types[i] || '', season: seasons[i] || '', form: forms[i] || '', quantity: quantities[i] || '' }));
    const regNumber = formData.get('registrationNumber') || ('KR' + Date.now().toString().slice(-8));
    const now = new Date();
    const submittedAt = now.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    return {
        fullName: formData.get('fullName') || '', fatherName: formData.get('fatherName') || '', age: formData.get('age') || '', gender: formData.get('gender') || '', phone: formData.get('phone') || '', village: formData.get('village') || '', panchayat: formData.get('panchayat') || '', block: formData.get('block') || '', district: formData.get('district') || '', state: formData.get('state') || '', registrationDate: formData.get('registrationDate') || '',
        socialCategory: formData.get('socialCategory') || '', familyMembers: formData.get('familyMembers') || '', livelihood: formData.get('livelihood') || '', shgMember: formData.get('shgMember') || '', collectNatural: formData.get('collectNatural') || '', collectionArea: formData.get('collectionArea') || '', products, productParts: formData.getAll('productParts[]'), estimatedQuantity: formData.get('estimatedQuantity') || '', collectionSeason: formData.get('collectionSeason') || '', currentBuyer: formData.get('currentBuyer') || '', processingAbility: formData.get('processingAbility') || '', support: formData.getAll('support[]'), assistanceOther: formData.get('assistanceOther') || '', applicantSignature: formData.get('applicantSignature') || '', place: formData.get('place') || '', declarationDate: formData.get('declarationDate') || '', surveyorSignature: formData.get('surveyorSignature') || '', termsAccepted: formData.get('termsAccepted') === 'on', photo: photoDataUrl, regNumber, submittedAt
    };
}

// ==========================================
// FORM SUBMISSION — now handled by confirmAndSubmit after review
// ==========================================
async function handleFormSubmit(e) {
    e.preventDefault();
    openReviewMode();
}

// ==========================================
// PDF GENERATION — Professional Premium Layout
// ==========================================
async function generatePDF(data) {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF('p', 'mm', 'a4');
    const W = 210, H = 297, ML = 17, MR = 17, CW = W - ML - MR;
    const GREEN = [27, 58, 26], MID = [45, 92, 44], GOLD = [200, 168, 75], TEXT = [35, 31, 25], GREY = [90, 85, 78], BORDER = [185, 185, 185], PALE = [248, 250, 246];
    const photoType = data.photo && data.photo.startsWith('data:image/png') ? 'PNG' : 'JPEG';
    const text = (v) => String(v || '—');
    const section = (title, y) => { doc.setFillColor(...GREEN); doc.rect(ML, y, CW, 7, 'F'); doc.setFillColor(...GOLD); doc.rect(ML, y, 2.5, 7, 'F'); doc.setTextColor(255,255,255); doc.setFont('helvetica','bold'); doc.setFontSize(8.5); doc.text(title, ML + 5, y + 4.7); return y + 9; };
    const line = (label, value, x, y, width) => { doc.setFont('helvetica','bold'); doc.setFontSize(7.8); doc.setTextColor(...GREY); doc.text(label, x, y); doc.setFont('helvetica','normal'); doc.setTextColor(...TEXT); const val = doc.splitTextToSize(text(value), width - 30); doc.text(val[0] || '—', x + 30, y); };
    const twoCol = (l1, v1, l2, v2, y) => { const half = CW/2; doc.setDrawColor(...BORDER); doc.setLineWidth(.25); doc.rect(ML,y,half,7); doc.rect(ML+half,y,half,7); line(l1,v1,ML+2,y+4.7,half-4); line(l2,v2,ML+half+2,y+4.7,half-4); return y+7; };
    const tableHeader = (cols, widths, y) => { doc.setFillColor(...MID); doc.rect(ML,y,CW,7,'F'); doc.setFont('helvetica','bold'); doc.setFontSize(7.2); doc.setTextColor(255,255,255); let x=ML; cols.forEach((c,i)=>{ doc.text(c,x+2,y+4.7); x+=widths[i]; }); return y+7; };
    const tableRow = (vals, widths, y, alt=true, h=7) => { if(alt){doc.setFillColor(...PALE);doc.rect(ML,y,CW,h,'F');} doc.setDrawColor(...BORDER);doc.setLineWidth(.25);let x=ML; vals.forEach((v,i)=>{doc.rect(x,y,widths[i],h);doc.setFont('helvetica','normal');doc.setFontSize(7.3);doc.setTextColor(...TEXT);doc.text(doc.splitTextToSize(text(v),widths[i]-4)[0]||'—',x+2,y+4.7);x+=widths[i];}); return y+h; };
    // Page 1 header closely follows the supplied registration form.
    doc.setFillColor(255,255,255); doc.rect(0,0,W,H,'F');
    if (data.photo) { try { doc.addImage(data.photo, photoType, 160, 9, 30, 36, undefined, 'FAST'); } catch(e) {} }
    doc.setFont('helvetica','bold'); doc.setTextColor(...GREEN); doc.setFontSize(13); doc.text('VASUDHA AUSHADH', ML, 15); doc.setFont('helvetica','normal'); doc.setFontSize(7.5); doc.text('(Krishi Udyamita Ikai)', ML, 20); doc.text('Sanchalak Sanstha: Aushadhiyog Pvt. Ltd.', ML, 25); doc.text('Website: www.aushadhiyog.com', ML, 30); doc.text('Sampark: 7004070520', ML, 35);
    doc.setFont('helvetica','bold'); doc.setFontSize(16); doc.setTextColor(...TEXT); doc.text('SANGRAHAK PANJIKARAN PRAपत्र', W/2, 49, {align:'center'}); doc.setFontSize(8); doc.text('(Prakritik roop se ugne wale aushadhiya paudhon evam gair-kashth van utpaadon ke sankalan hetu)', W/2, 55, {align:'center'});
    doc.setFont('helvetica','normal'); doc.setFontSize(7.2); doc.setTextColor(...GREY); doc.text('Pariyोजना ka uddeshya: prakritik roop se uplabdh aushadhiya paudhon evam anya gair-kashth van utpaadon ke satat sangrah, prasanskaran tatha vipanan se parivaron ko aajeevika ke avsar dena.', ML, 64, {maxWidth:CW-4});
    let y=76; y=twoCol('Panjikaran Sankhya:',data.regNumber,'Panjikaran Dinank:',data.registrationDate || data.submittedAt.split(',')[0],y); y+=4;
    y=section('1. SANGRAHAK KA VYAKTIGAT VIVARAN',y); y=twoCol('Aavedak ka Naam:',data.fullName,'Gram:',data.village,y); y=twoCol('Pita/Pati ka Naam:',data.fatherName,'Panchayat:',data.panchayat,y); y=twoCol('Aayu:',data.age+' varsh','Prakhand:',data.block,y); y=twoCol('Ling:',data.gender,'Jila:',data.district,y); y=twoCol('Mobile Number:',data.phone,'Rajya:',data.state,y); y+=5;
    y=section('2. SAMAJIK EVAM AARTHIK VIVARAN',y); y=twoCol('Samajik Shreni:',data.socialCategory,'Parivar Sadasya:',data.familyMembers,y); y=twoCol('Mukhya Aajeevika:',data.livelihood,'SHG se Juda:',data.shgMember,y); y+=5;
    y=section('3. PRAKRITIK AUSHADHIYA UTPAAD SANGRAH',y); y=twoCol('Prakritik Paudhe Sangrah:',data.collectNatural,'Pramukh Kshetra:',data.collectionArea,y); y+=2;
    const widths=[10,43,38,35,28,22]; y=tableHeader(['Kram','Utpaad ka Naam','Utpaad ka Prakar','Uplabdhata Ritu/Maas','Sukha/Kachcha','Maatra kg'],widths,y); const rows=data.products.filter(p=>p.name||p.type||p.season||p.quantity); for(let i=0;i<5;i++){const p=rows[i]||{}; y=tableRow([String(i+1),p.name,p.type,p.season,p.form,p.quantity],widths,y,i%2===0,7);}
    // Page 2
    doc.addPage(); doc.setFillColor(255,255,255); doc.rect(0,0,W,H,'F'); doc.setFont('helvetica','bold'); doc.setTextColor(...GREEN); doc.setFontSize(11); doc.text('SANGRAHAK PANJIKARAN PRAपत्र — Jari', ML, 16); doc.setDrawColor(...GOLD); doc.line(ML,20,W-MR,20); y=29;
    y=section('3. PRAKRITIK UTPAAD SANGRAH — AAGE',y); y=twoCol('Pramukh Bhaag:',data.productParts.join(', '),'Anumanit Maatra:',data.estimatedQuantity,y); y=twoCol('Uplabdh Avadhi/Mausam:',data.collectionSeason,'Vartaman Kharidar:',data.currentBuyer,y); y=twoCol('Safai/Sukhai/Chhantai:',data.processingAbility,'', '',y); y+=5;
    y=section('4. PARIYOJNA SE APEKSHIT SAHYOG',y); doc.setFont('helvetica','normal'); doc.setFontSize(8); doc.setTextColor(...TEXT); doc.text('Aapko kis prakaar ki sahayata chahiye?',ML,y); y+=6; const support=[...data.support]; if(data.assistanceOther) support.push('Anya: '+data.assistanceOther); support.forEach((s,i)=>{ doc.setDrawColor(...BORDER); doc.rect(ML,y,CW,7); doc.setFontSize(7.5); doc.text('☐ '+s,ML+3,y+4.7); y+=7; }); y+=7;
    y=section('7. AAVEDAK KI GHOSHNA',y); const declaration='Main ghoshana karta/karti hoon ki is prapatra mein di gayi jaankari meri jaankari ke anusaar satya hai. Main prakritik roop se uplabdh aushadhiya paudhon evam gair-kashth van utpaadon ka sangrah paryavaran sanrakshan, jaiv vividhta tatha lagu kanoonon evam sthaniya niyamon ka paalan karte hue karunga/karoongi. Main durlabh evam sanrakshit prajatiyon ke avaidh sangrah, anavashyak kataai tatha prakritik sansadhanon ko nuksan pahunchane wali gatividhiyon mein bhaag nahi loonga/loongi. Main Vasudha Aushadh ke madhyam se prashikshan, sangrah, prasanskaran evam vipanan sambandhi suvidhaon ka laabh lene ke liye sahmat hoon.'; doc.setFont('helvetica','normal'); doc.setFontSize(8); doc.setTextColor(...TEXT); const declLines=doc.splitTextToSize(declaration,CW); doc.text(declLines,ML,y); y+=declLines.length*4.4+10;
    line('Aavedak Hastakshar/Angootha:',data.applicantSignature,ML,y,CW/2); line('Sthan:',data.place,ML+CW/2,y,CW/2); y+=10; line('Dinank:',data.declarationDate,ML,y,CW/2); y+=20; line('Sarvekshak ke Hastakshar:',data.surveyorSignature,ML,y,CW/2); line('Adhikrit Pratinidhi, Vasudha Aushadh','Aushadhiyog Pvt. Ltd.',ML+CW/2,y,CW/2);
    doc.setFillColor(...GREEN); doc.rect(0,H-9,W,9,'F'); doc.setTextColor(255,255,255); doc.setFontSize(6.5); doc.text('Aushadhiyog Pvt. Ltd. | Registration No: '+data.regNumber,W/2,H-3.5,{align:'center'});
    return doc.output('blob');
}

// ==========================================
// DOWNLOAD PDF
// ==========================================
async function downloadPDFPreview() {
    try {
        const formData = collectFormData();
        const pdfBlob = await generatePDF(formData);
        const url = URL.createObjectURL(pdfBlob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `Sangrahak_Registration_${formData.regNumber}.pdf`;
        a.click();
        URL.revokeObjectURL(url);
    } catch (e) {
        showNotification(formText('PDF डाउनलोड में त्रुटि: ', 'PDF download error: ') + e.message, 'error');
    }
}

// ==========================================
// PDF delivery goes through the shared server-side endpoint. Telegram credentials
// are kept in Supabase Function Secrets, never in this public frontend.
async function sendPDFToTelegram(pdfBlob, data) {
    if (!(pdfBlob instanceof Blob) || pdfBlob.type !== 'application/pdf') {
        throw new Error('PDF could not be generated. Please review the form and try again.');
    }
    const reference = String(data.farmerId || data.regNumber || '').slice(0, 120);
    const fileName = `Collector_Registration_${reference || 'form'}.pdf`.replace(/[^A-Za-z0-9._-]/g, '_');
    const upload = new FormData();
    upload.append('source', 'collector');
    upload.append('filename', fileName);
    upload.append('caption', `Collector Registration${reference ? ` | ID: ${reference}` : ''}`);
    upload.append('document', pdfBlob, fileName);

    const response = await fetch(TELEGRAM_PDF_ENDPOINT, {
        method: 'POST',
        headers: {
            apikey: CONFIG.supabaseKey,
            Authorization: `Bearer ${CONFIG.supabaseKey}`
        },
        body: upload,
        signal: AbortSignal.timeout(30000)
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || result.ok !== true) {
        throw new Error(result.error || `PDF delivery failed (${response.status}). No Telegram confirmation was received.`);
    }
    return result;
}

// NOTIFICATION
// ==========================================
function showNotification(message, type = 'info') {
    const notification = document.createElement('div');
    notification.className = `fixed top-4 right-4 z-50 px-6 py-4 rounded-xl shadow-xl transform transition-all duration-300 text-white max-w-xs`;
    notification.style.background = type === 'success' ? '#16a34a' : type === 'error' ? '#dc2626' : '#2563eb';
    notification.style.transform = 'translateX(500px)';
    notification.textContent = message;
    document.body.appendChild(notification);
    setTimeout(() => { notification.style.transform = 'translateX(0)'; }, 10);
    setTimeout(() => {
        notification.style.transform = 'translateX(500px)';
        setTimeout(() => { if (document.body.contains(notification)) document.body.removeChild(notification); }, 300);
    }, 5000);
}
