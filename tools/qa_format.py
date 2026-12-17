"""Answer and tolerance formatting shared by the build scripts (paper Table S5)."""


def fmt_num(v):
    s = ('%.3f' % v).rstrip('0').rstrip('.')
    return s


def tolerance_text(r):
    """Scoring tolerance following the paper's Table S5."""
    a, t = r['answer'], r['tolerance'] or {}
    typ = a['answer_type']
    if typ == 'timestamp':
        return '± 0.5 s'
    if typ == 'clock_hour':
        return 'exact hour'
    if typ in ('joint', 'object'):
        return 'exact option'
    if typ == 'object_set':
        return 'exact set'
    if typ == 'ordered_objects':
        return 'exact order'
    ref = abs(float(t.get('reference_value', a.get('public_value', 0)) or 0))
    units = t.get('units') or a.get('units') or ''
    if units == 'deg':
        # The released data uses a 10° floor; Table S5 of the paper says 12° (a typo).
        tol = max(float(t.get('absolute_floor', 10.0)), 0.05 * ref)
        return '± %s°' % fmt_num(tol)
    tol = max(float(t.get('absolute_floor', 0.05)), 0.05 * ref)
    return '± %s %s' % (fmt_num(tol), units)


def answer_text(r):
    a = r['answer']
    typ = a['answer_type']
    if typ in ('metres', 'number'):
        return '%s m' % fmt_num(a['public_value'])
    if typ == 'timestamp':
        return '%s s' % fmt_num(a['public_value'])
    if typ == 'clock_hour':
        return a['public_value']
    if typ == 'numeric':
        u = (r['tolerance'] or {}).get('units')
        v = fmt_num(a['public_value'])
        return v + ('°' if u == 'deg' else (' ' + u if u else ''))
    return None  # option answers are marked on the options
