/* script.js */
const cleanStr = (str) => str ? str.replace(/\s+/g, ' ').trim() : '';

function parseDateString(str) {
  if (!str) return null;
  let clean = str.trim().split('T')[0].split(' ')[0]; 
  if (clean.includes('-')) {
    let parts = clean.split('-');
    if (parts.length === 3) {
      let y = parseInt(parts[0], 10), m = parseInt(parts[1], 10), d = parseInt(parts[2], 10);
      if (parts[0] < 1000) { 
         d = parseInt(parts[0], 10); m = parseInt(parts[1], 10); y = parseInt(parts[2], 10);
      }
      if (y > 2400) y -= 543;
      return { day: d, month: m, year: y };
    }
  }
  return null;
}

function getMonthYearThai(dateObj) {
  if (!dateObj) return "";
  const months = ["มกราคม","กุมภาพันธ์","มีนาคม","เมษายน","พฤษภาคม","มิถุนายน","กรกฎาคม","สิงหาคม","กันยายน","ตุลาคม","พฤศจิกายน","ธันวาคม"];
  return `${months[dateObj.month - 1]} ${dateObj.year + 543}`;
}

window.onload = function() {
  let today = new Date();
  let yyyy = today.getFullYear();
  let mm = String(today.getMonth() + 1).padStart(2, '0');
  
  document.getElementById('monthPicker').value = `${yyyy}-${mm}`;
  updateReport();
};

function updateReport() {
  const picker = document.getElementById('monthPicker');
  if (!picker.value) return;

  const parts = picker.value.split('-');
  const selectedYear = parts[0];
  const selectedMonth = parts[1];
  
  const selectedDateObj = {
    year: parseInt(selectedYear, 10),
    month: parseInt(selectedMonth, 10)
  };

  const monthYearStr = getMonthYearThai(selectedDateObj);

  if(document.getElementById('subjectMonthText')) document.getElementById('subjectMonthText').innerText = monthYearStr;
  if(document.getElementById('monthText')) document.getElementById('monthText').innerText = monthYearStr;

  fetchStaffData();
  fetchIncidentData(selectedYear, selectedMonth);
  fetchScanData(selectedYear, selectedMonth);
  fetchSatisfactionData(selectedYear, selectedMonth); 
}

// -------------------------------------------------------------
// ฟังก์ชัน 1: ดึงอัตราตามสัญญา
// -------------------------------------------------------------
async function fetchStaffData() {
  try {
    const response = await fetch(STAFF_DATA_URL);
    if (!response.ok) throw new Error('ไม่สามารถเชื่อมต่อได้');
    let text = await response.text();
    const match = text.match(/google\.visualization\.Query\.setResponse\(([\s\S\w]+)\);?/);
    if (match && match[1]) text = match[1];

    const jsonData = JSON.parse(text);
    const rows = jsonData.table.rows;

    rows.forEach(row => {
      if (!row || !row.c || row.c.length < 2) return;
      const areaCell = row.c[0];
      const quotaCell = row.c[1];

      if (!areaCell || !areaCell.v) return;
      const area = String(areaCell.v).trim();
      const quota = quotaCell && quotaCell.v !== null ? String(quotaCell.v).trim() : "";

      if (area.includes("ส่วนกลาง")) setCell('staff-quota-1', quota);
      else if (area.includes("สิริวิทยา")) setCell('staff-quota-2', quota);
      else if (area.includes("ศูนย์การเรียนรู้")) setCell('staff-quota-3', quota);
      else if (area.includes("สิทธาคาร")) setCell('staff-quota-4', quota);
      else if (area.includes("รุกขชาติ")) setCell('staff-quota-5', quota);
      else if (area.includes("หอพัก")) setCell('staff-quota-6', quota);
    });
  } catch (err) {
    console.error("Error in fetchStaffData:", err);
  }
}

// -------------------------------------------------------------
// ฟังก์ชัน 2: ดึงข้อมูลการขาด/ทิ้งจุด และตั้งค่าสถานะ (ตาราง 1 และ 3)
// -------------------------------------------------------------
async function fetchIncidentData(selectedYear, selectedMonth) {
  try {
    // รีเซ็ตค่าตารางที่ 1 และ 3
    for (let i = 1; i <= 6; i++) {
        setCell(`staff-miss-${i}`, "-");
        setCell(`staff-status-${i}`, "");
        setCell(`fine-count-${i}`, ""); 
        setCell(`fine-total-${i}`, ""); 
    }

    const response = await fetch(INCIDENT_DATA_URL);
    if (!response.ok) throw new Error('ไม่สามารถเชื่อมต่อได้');
    let text = await response.text();
    
    const match = text.match(/google\.visualization\.Query\.setResponse\(([\s\S\w]+)\);?/);
    if (match && match[1]) text = match[1];

    const jsonData = JSON.parse(text);
    const rows = jsonData.table.rows;

    let missCounts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 };

    rows.forEach(row => {
      if (!row || !row.c) return;

      const areaCell = row.c.length > 7 ? row.c[7] : null;  
      const dateCell = row.c.length > 8 ? row.c[8] : null;  
      const typeCell = row.c.length > 14 ? row.c[14] : null; 

      if (!areaCell || !areaCell.v || !dateCell || !dateCell.v || !typeCell || !typeCell.v) return;

      const area = String(areaCell.v).trim();
      const type = String(typeCell.v).trim();
      let dateStr = String(dateCell.v).trim();

      // กรองเอาเฉพาะรายการที่ระบุว่า "ปรับ รปภ."
      if (!type.includes("ปรับ รปภ.")) return;

      let rowYear = "";
      let rowMonth = "";

      if (dateStr.startsWith("Date(")) {
        const dMatch = dateStr.match(/Date\((\d+),\s*(\d+),\s*(\d+)/);
        if (dMatch) {
          rowYear = dMatch[1];
          rowMonth = String(parseInt(dMatch[2], 10) + 1).padStart(2, '0');
        }
      } else {
        const parts = dateStr.split('-');
        if (parts.length >= 2) {
          rowYear = parts[0];
          rowMonth = parts[1];
        }
      }

      // นับยอดถ้าเดือน/ปีตรงกับที่ผู้ใช้เลือก
      if (rowYear === selectedYear && rowMonth === selectedMonth) {
        if (area.includes("ส่วนกลาง")) missCounts[1]++;
        else if (area.includes("สิริวิทยา")) missCounts[2]++;
        else if (area.includes("ศูนย์การเรียนรู้")) missCounts[3]++;
        else if (area.includes("สิทธาคาร")) missCounts[4]++;
        else if (area.includes("รุกขชาติ")) missCounts[5]++;
        else if (area.includes("หอพัก")) missCounts[6]++;
      }
    });

    // นำผลลัพธ์ใส่ตารางที่ 1 และ 3
    for (let i = 1; i <= 6; i++) {
      if (missCounts[i] > 0) {
        // ตารางที่ 1
        setCell(`staff-miss-${i}`, missCounts[i]); 
        setCell(`staff-status-${i}`, "ไม่ครบถ้วน"); 
        
        // ตารางที่ 3
        setCell(`fine-count-${i}`, missCounts[i]); 
        let totalFine = missCounts[i] * 1000;
        setCell(`fine-total-${i}`, totalFine.toLocaleString()); 
      } else {
        // ตารางที่ 1
        setCell(`staff-miss-${i}`, "-"); 
        setCell(`staff-status-${i}`, "ครบถ้วน"); 
        
        // ตารางที่ 3
        setCell(`fine-count-${i}`, "-"); 
        setCell(`fine-total-${i}`, "-"); 
      }
    }

  } catch (err) {
    console.error("Error in fetchIncidentData:", err);
  }
}

// ฟังก์ชันช่วยเหลือสำหรับใส่ข้อมูล
function setCell(id, value) {
  const el = document.getElementById(id);
  if (el) el.innerText = value;
}

function makeAllTablesEditable() {
  const allTableCells = document.querySelectorAll('table.doc-table td');
  allTableCells.forEach(td => {
    if (!td.hasAttribute('contenteditable')) {
      td.setAttribute('contenteditable', 'true');
      td.addEventListener('focus', function() {
        this.style.outline = '1px dashed #999';
        this.style.backgroundColor = '#fafafa';
      });
      td.addEventListener('blur', function() {
        this.style.outline = 'none';
        this.style.backgroundColor = '';
      });
    }
  });
}

const tableObserver = new MutationObserver(() => { makeAllTablesEditable(); });
tableObserver.observe(document.body, { childList: true, subtree: true });
makeAllTablesEditable();

// -------------------------------------------------------------
// ฟังก์ชัน 3: ดึงข้อมูลการสแกนจุดจริง และคำนวณเปอร์เซ็นต์
// -------------------------------------------------------------
async function fetchScanData(selectedYear, selectedMonth) {
  try {
    // รีเซ็ตค่าตารางเก่า
    for (let i = 1; i <= 6; i++) {
        setCell(`scan-actual-${i}`, "");
        setCell(`scan-percent-${i}`, "");
    }

    const response = await fetch(SCAN_DATA_URL);
    if (!response.ok) throw new Error('ไม่สามารถเชื่อมต่อข้อมูลสแกนได้');
    let text = await response.text();
    
    const match = text.match(/google\.visualization\.Query\.setResponse\(([\s\S\w]+)\);?/);
    if (match && match[1]) text = match[1];

    const jsonData = JSON.parse(text);
    const rows = jsonData.table.rows;

    let scanCounts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 };

    rows.forEach(row => {
      if (!row || !row.c) return;

      const dateCell = row.c[0];
      const deptCell = row.c[1];

      if (!dateCell || !dateCell.v || !deptCell || !deptCell.v) return;

      let dateStr = String(dateCell.f || dateCell.v).trim();
      const dept = String(deptCell.v).trim();

      let rowYear = "";
      let rowMonth = "";

      // แกะวันที่จากรูปแบบ 10/19/2026 หรือ Date()
      if (dateStr.startsWith("Date(")) {
        const dMatch = dateStr.match(/Date\((\d+),\s*(\d+),\s*(\d+)/);
        if (dMatch) {
          rowYear = dMatch[1];
          rowMonth = String(parseInt(dMatch[2], 10) + 1).padStart(2, '0');
        }
      } else if (dateStr.includes("/")) {
        const parts = dateStr.split(' ')[0].split('/'); 
        if (parts.length === 3) { // รูปแบบ MM/DD/YYYY
           rowMonth = parts[0].padStart(2, '0');
           rowYear = parts[2];
        }
      } else if (dateStr.includes("-")) {
        const parts = dateStr.split(' ')[0].split('-');
        if (parts.length === 3) { // รูปแบบ YYYY-MM-DD
           rowYear = parts[0];
           rowMonth = parts[1].padStart(2, '0');
        }
      }

      // นับยอดถ้าตรงกับเดือนที่ผู้ใช้เลือก
      if (rowYear === selectedYear && rowMonth === selectedMonth) {
        if (dept.includes("ส่วนกลาง")) scanCounts[1]++;
        else if (dept.includes("สิริวิทยา")) scanCounts[2]++;
        else if (dept.includes("ศูนย์การเรียนรู้")) scanCounts[3]++;
        else if (dept.includes("สิทธาคาร")) scanCounts[4]++;
        else if (dept.includes("รุกขชาติ")) scanCounts[5]++;
        else if (dept.includes("หอพัก")) scanCounts[6]++;
      }
    });

    // นำผลลัพธ์ใส่ตาราง
    for (let i = 1; i <= 6; i++) {
      const quotaEl = document.getElementById(`scan-quota-${i}`);
      let quota = 0;
      
      // ดึงเป้าหมายการสแกนจากตาราง
      if (quotaEl && quotaEl.innerText.trim() !== "") {
        quota = parseInt(quotaEl.innerText.trim(), 10);
      }

      if (scanCounts[i] > 0) {
        setCell(`scan-actual-${i}`, scanCounts[i]); // ใส่จำนวนครั้งที่สแกนจริง
        
        // คำนวณเปอร์เซ็นต์และเติมเครื่องหมาย %
        if (quota > 0) {
          let percent = (scanCounts[i] / quota) * 100;
          setCell(`scan-percent-${i}`, percent.toFixed(2) + '%'); // เพิ่ม + '%' ต่อท้ายตรงนี้
        }
      } else {
        // กรณีเดือนนั้นไม่มีข้อมูลการสแกนเลย
        setCell(`scan-actual-${i}`, "-");
        setCell(`scan-percent-${i}`, "-");
      }
    }

  } catch (err) {
    console.error("Error in fetchScanData:", err);
  }
}
// -------------------------------------------------------------
// ฟังก์ชัน 4: ดึงข้อมูลความพึงพอใจจากทั้ง 2 ชีท (ส่วนงาน + ส่วนกลาง)
// -------------------------------------------------------------
async function fetchSatisfactionData(selectedYear, selectedMonth) {
  try {
    // รีเซ็ตค่าตารางที่ 4
    for (let i = 1; i <= 6; i++) {
        setCell(`sat-count-${i}`, "-");
        setCell(`sat-c1-${i}`, "-");
        setCell(`sat-c2-${i}`, "-");
        setCell(`sat-c3-${i}`, "-");
        setCell(`sat-c4-${i}`, "-");
        setCell(`sat-c5-${i}`, "-");
    }

    // โครงสร้างเก็บข้อมูลชั่วคราว
    let stats = {
      1: { count: 0, c1: [], c2: [], c3: [], c4: [], c5: [] },
      2: { count: 0, c1: [], c2: [], c3: [], c4: [], c5: [] },
      3: { count: 0, c1: [], c2: [], c3: [], c4: [], c5: [] },
      4: { count: 0, c1: [], c2: [], c3: [], c4: [], c5: [] },
      5: { count: 0, c1: [], c2: [], c3: [], c4: [], c5: [] },
      6: { count: 0, c1: [], c2: [], c3: [], c4: [], c5: [] }
    };

    const parseVal = (cell) => {
      if (!cell || cell.v === null || cell.v === undefined) return null;
      let val = parseFloat(cell.v);
      return isNaN(val) ? null : val;
    };

    // ==========================================
    // 1. ดึงข้อมูลชีทเดิม (ส่วนงาน พื้นที่ 2-6)
    // ==========================================
    try {
      const res1 = await fetch(SATISFACTION_DATA_URL);
      if (res1.ok) {
        let text1 = await res1.text();
        let match1 = text1.match(/google\.visualization\.Query\.setResponse\(([\s\S\w]+)\);?/);
        if (match1) {
          let json1 = JSON.parse(match1[1]);
          json1.table.rows.forEach(row => {
            if (!row || !row.c) return;
            const areaCell = row.c[3];
            if (!areaCell || !areaCell.v) return;
            
            const area = String(areaCell.v).trim();
            let rowYear = "", rowMonth = "";
            
            if (row.c[2] && row.c[2].v && row.c[1] && row.c[1].v) {
              let yNum = parseInt(row.c[2].v, 10);
              if (yNum > 2400) yNum -= 543;
              rowYear = String(yNum);
              let mVal = String(row.c[1].v).trim();
              const monthMap = { "มกราคม":"01","กุมภาพันธ์":"02","มีนาคม":"03","เมษายน":"04","พฤษภาคม":"05","มิถุนายน":"06","กรกฎาคม":"07","สิงหาคม":"08","กันยายน":"09","ตุลาคม":"10","พฤศจิกายน":"11","ธันวาคม":"12" };
              rowMonth = monthMap[mVal] || String(mVal).padStart(2, '0');
            } else if (row.c[0] && row.c[0].v) {
              let dateStr = String(row.c[0].f || row.c[0].v).trim();
              if (dateStr.startsWith("Date(")) {
                const dMatch = dateStr.match(/Date\((\d+),\s*(\d+),\s*(\d+)/);
                if (dMatch) {
                  rowYear = dMatch[1];
                  rowMonth = String(parseInt(dMatch[2], 10) + 1).padStart(2, '0');
                }
              }
            }

            let areaIdx = 0;
            if (area.includes("สิริวิทยา")) areaIdx = 2;
            else if (area.includes("ศูนย์การเรียนรู้")) areaIdx = 3;
            else if (area.includes("สิทธาคาร")) areaIdx = 4;
            else if (area.includes("รุกขชาติ")) areaIdx = 5;
            else if (area.includes("หอพัก")) areaIdx = 6;

            // บันทึกเฉพาะส่วนงาน
            if (areaIdx >= 2 && rowYear === selectedYear && rowMonth === selectedMonth) {
              stats[areaIdx].count += (parseVal(row.c[4]) || 0);
              let c1 = parseVal(row.c[5]); let c2 = parseVal(row.c[6]);
              let c3 = parseVal(row.c[7]); let c4 = parseVal(row.c[8]); let c5 = parseVal(row.c[9]);
              
              if (c1 !== null) stats[areaIdx].c1.push(c1);
              if (c2 !== null) stats[areaIdx].c2.push(c2);
              if (c3 !== null) stats[areaIdx].c3.push(c3);
              if (c4 !== null) stats[areaIdx].c4.push(c4);
              if (c5 !== null) stats[areaIdx].c5.push(c5);
            }
          });
        }
      }
    } catch (err1) { console.error("โหลดข้อมูลส่วนงานพลาด:", err1); }

    // ==========================================
    // 2. ดึงข้อมูลชีทใหม่ (ส่วนกลาง พื้นที่ 1)
    // ==========================================
    try {
      if (typeof SATISFACTION_CENTRAL_URL !== 'undefined') {
        const res2 = await fetch(SATISFACTION_CENTRAL_URL);
        if (res2.ok) {
          let text2 = await res2.text();
          let match2 = text2.match(/google\.visualization\.Query\.setResponse\(([\s\S\w]+)\);?/);
          if (match2) {
            let json2 = JSON.parse(match2[1]);
            json2.table.rows.forEach(row => {
              if (!row || !row.c) return;
              const dateCell = row.c[0];
              const areaCell = row.c[1];
              
              if (!dateCell || !dateCell.v || !areaCell || !areaCell.v) return;

              const area = String(areaCell.v).trim();
              let dateStr = String(dateCell.f || dateCell.v).trim();
              
              let rowYear = "", rowMonth = "";
              let datePart = dateStr.split(' ')[0]; 
              if (datePart.includes('/')) {
                let parts = datePart.split('/');
                if (parts.length === 3) {
                  rowMonth = parts[1].padStart(2, '0');
                  rowYear = parts[2];
                }
              }

              // บันทึกเฉพาะส่วนกลาง
              if (area.includes("ส่วนกลาง") && rowYear === selectedYear && rowMonth === selectedMonth) {
                stats[1].count += 1; // นับเพิ่มทีละ 1
                let c1 = parseVal(row.c[2]); let c2 = parseVal(row.c[3]);
                let c3 = parseVal(row.c[4]); let c4 = parseVal(row.c[5]); let c5 = parseVal(row.c[6]);

                if (c1 !== null) stats[1].c1.push(c1);
                if (c2 !== null) stats[1].c2.push(c2);
                if (c3 !== null) stats[1].c3.push(c3);
                if (c4 !== null) stats[1].c4.push(c4);
                if (c5 !== null) stats[1].c5.push(c5);
              }
            });
          }
        }
      }
    } catch (err2) { console.error("โหลดข้อมูลส่วนกลางพลาด:", err2); }

    // ==========================================
    // 3. คำนวณค่าเฉลี่ยและแสดงผล
    // ==========================================
    const calcAvg = (arr) => {
      if (!arr || arr.length === 0) return "-";
      let sum = arr.reduce((a, b) => a + b, 0);
      return (sum / arr.length).toFixed(2);
    };

    for (let i = 1; i <= 6; i++) {
      if (stats[i].count > 0) {
        setCell(`sat-count-${i}`, stats[i].count);
        setCell(`sat-c1-${i}`, calcAvg(stats[i].c1));
        setCell(`sat-c2-${i}`, calcAvg(stats[i].c2));
        setCell(`sat-c3-${i}`, calcAvg(stats[i].c3));
        setCell(`sat-c4-${i}`, calcAvg(stats[i].c4));
        setCell(`sat-c5-${i}`, calcAvg(stats[i].c5));
      }
    }

  } catch (err) {
    console.error("Error in fetchSatisfactionData:", err);
  }
}