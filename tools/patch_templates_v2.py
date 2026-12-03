"""템플릿 v2 패치 (2026-12-03, 테스터 1차 수정 요청)
1) 수강학년 체크칸 5·6학년 추가: [1·2학년][3·4학년][5학년][6학년]
2) 팀형(PBL·PjBL·IC-PBL·IC-PjBL) 유형별 평가표: 세부항목·평가자·비율 칸의 줄 병합을 풀고
   모든 줄에 {{eval_rN_item}} {{eval_rN_rater}} {{eval_rN_pct}} 자리표시자 (N = 표의 줄 번호)

usage: python3 -I tools/patch_templates_v2.py <in.hwpx> <out.hwpx> <team:0|1>
"""
import sys, re, zipfile, copy
from lxml import etree

HP = '{http://www.hancom.co.kr/hwpml/2011/paragraph}'
src, dst, team = sys.argv[1], sys.argv[2], sys.argv[3] == '1'
zin = zipfile.ZipFile(src)


def strip_lineseg(el):
    for ls in list(el.iter(HP + 'linesegarray')):
        ls.getparent().remove(ls)


def patch_grades(root):
    cbs = {cb.get('name'): cb for cb in root.iter(HP + 'checkBtn') if (cb.get('name') or '').startswith('o_grade_')}
    if not cbs:
        return False
    assert sorted(cbs) == ['o_grade_1', 'o_grade_2', 'o_grade_3', 'o_grade_4'], cbs.keys()
    runs = [cbs[f'o_grade_{i}'].getparent() for i in range(1, 5)]
    tr = runs[0].getparent().getparent().getparent().getparent()  # run>p>subList>tc>tr
    assert tr.tag == HP + 'tr'

    def item(n, src_run):
        cb = copy.deepcopy(src_run.find(HP + 'checkBtn'))
        cb.set('name', f'o_grade_{n}')
        cb.set('value', 'UNCHECKED')
        t = etree.Element(HP + 't')
        t.text = f' {n}학년  '
        return [cb, t]

    layout = [[1, 2], [3, 4], [5], [6]]
    for run, nums in zip(runs, layout):
        tmpl = runs[0]
        new = []
        for n in nums:
            new += item(n, tmpl)
        for ch in list(run):
            run.remove(ch)
        for ch in new:
            run.append(ch)
    strip_lineseg(tr)
    return True


def set_text(tc, text):
    sub = tc.find(HP + 'subList')
    ps = sub.findall(HP + 'p')
    for p in ps[1:]:
        sub.remove(p)
    p = ps[0]
    runs = p.findall(HP + 'run')
    for r in runs[1:]:
        p.remove(r)
    run = runs[0]
    for ch in list(run):
        run.remove(ch)
    t = etree.SubElement(run, HP + 't')
    t.text = text
    strip_lineseg(p)


def patch_eval(root):
    for tbl in root.iter(HP + 'tbl'):
        txt = ''.join(tbl.itertext())
        if 'eval_r1_pct' not in txt or 'eval_mid' in txt:
            continue
        trs = tbl.findall(HP + 'tr')
        last = len(trs) - 1  # 총합 줄
        # 줄 높이: 그 줄의 1칸짜리 셀 높이
        def row_h(r):
            for tc in trs[r].findall(HP + 'tc'):
                if tc.find(HP + 'cellSpan').get('rowSpan') == '1':
                    return tc.find(HP + 'cellSz').get('height')
            return '2048'
        kinds = {2: 'item', 3: 'rater', 4: 'pct'}
        heights = {r: row_h(r) for r in range(1, last)}
        # 새로 만든 칸의 테두리: 같은 열의 맨 아래 보통 줄(기타 줄)과 같게
        base_bf = {int(c.find(HP + 'cellAddr').get('colAddr')): c.get('borderFillIDRef') for c in trs[last - 1].findall(HP + 'tc')}
        for r in range(1, last):
            for tc in list(trs[r].findall(HP + 'tc')):
                col = int(tc.find(HP + 'cellAddr').get('colAddr'))
                if col not in kinds:
                    continue
                span = int(tc.find(HP + 'cellSpan').get('rowSpan'))
                if span > 1:
                    tc.find(HP + 'cellSpan').set('rowSpan', '1')
                    for j in range(1, span):
                        nc = copy.deepcopy(tc)
                        nc.find(HP + 'cellAddr').set('rowAddr', str(r + j))
                        nc.find(HP + 'cellSz').set('height', heights[r + j])
                        nc.set('borderFillIDRef', base_bf.get(col, nc.get('borderFillIDRef')))
                        set_text(nc, '{{eval_r%d_%s}}' % (r + j, kinds[col]))
                        tgt = trs[r + j]
                        cells = tgt.findall(HP + 'tc')
                        idx = sum(1 for c in cells if int(c.find(HP + 'cellAddr').get('colAddr')) < col)
                        tgt.insert(list(tgt).index(cells[idx]) if idx < len(cells) else len(tgt), nc)
                    tc.find(HP + 'cellSz').set('height', heights[r])
                set_text(tc, '{{eval_r%d_%s}}' % (r, kinds[col]))
        return True
    return False


out = zipfile.ZipFile(dst, 'w')
done = {'grade': False, 'eval': not team}
for info in zin.infolist():
    data = zin.read(info.filename)
    if re.match(r'Contents/section\d+\.xml$', info.filename):
        root = etree.fromstring(data)
        if patch_grades(root):
            done['grade'] = True
        if team and patch_eval(root):
            done['eval'] = True
        data = etree.tostring(root, xml_declaration=True, encoding='UTF-8', standalone=True)
    out.writestr(info, data, compress_type=zipfile.ZIP_STORED if info.filename == 'mimetype' else zipfile.ZIP_DEFLATED)
out.close()
assert all(done.values()), done
print('ok', dst)
