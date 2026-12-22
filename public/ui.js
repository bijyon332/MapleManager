/**
 * mmUI: 全アプリ共通の小さな画面部品（見た目は style.css の「共通部品」）。
 *  - toast    … 画面の下の知らせ。undo を渡すと数秒間「戻す」が出る。
 *  - skeleton … アプリの読み込みが終わるまで出す骨格。
 * Party Builder（iframe）でも読むので、ほかのファイルには頼らない。
 */
const mmUI = (() => {
    let timer = 0;

    /** msg は文字だけ（HTML にしない。キャラ名などがそのまま入るため）。kind: ok / warn / err */
    function toast(msg, { kind = '', undo = null, ms = 0 } = {}) {
        document.querySelectorAll('.mm-toast').forEach((t) => t.remove());
        clearTimeout(timer);
        const box = document.createElement('div');
        box.className = `mm-toast ${kind} ${undo ? 'has-undo' : ''}`;
        box.setAttribute('role', kind === 'err' ? 'alert' : 'status');
        const text = document.createElement('span');
        text.textContent = msg;
        box.appendChild(text);
        if (undo) {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'btn btn-sm';
            b.textContent = '戻す';
            b.addEventListener('click', () => { box.remove(); clearTimeout(timer); undo(); });
            box.appendChild(b);
        }
        document.body.appendChild(box);
        const close = () => { clearTimeout(timer); timer = setTimeout(() => box.remove(), ms || (undo ? 7000 : 3000)); };
        // 「戻す」を押そうとしている間は消さない
        box.addEventListener('mouseenter', () => clearTimeout(timer));
        box.addEventListener('mouseleave', close);
        close();
    }

    const bar = (cls = '', w = '') => `<span class="mm-skel-b ${cls}"${w ? ` style="width:${w}"` : ''}></span>`;
    const sec = (rows, h = '') => `<section class="mm-sec">${bar('mm-skel-h', h)}${Array.from({ length: rows }, () => bar('mm-skel-r')).join('')}</section>`;
    const face = (...secs) => `<div class="mm-face">${secs.join('')}</div>`;

    /** type: split＝入力と結果の2列、table＝全幅の表、cards＝カード、read＝読み物 */
    function skeleton(type = 'table') {
        const body = type === 'split' ? face(sec(3), sec(5), sec(3)) + face(sec(7))
            : type === 'cards' ? Array.from({ length: 8 }, () => face(sec(2, '45%'))).join('')
            : type === 'read' ? face(sec(2), sec(4))
            : face(sec(1), sec(10));
        return `<div class="mm-skel is-${type}" role="status" aria-label="読み込み中">${body}</div>`;
    }

    return { toast, skeleton };
})();
window.mmUI = mmUI;
