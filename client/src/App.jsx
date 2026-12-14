import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { api, setAccessToken } from './api.js';
import RouteMap from './RouteMap.jsx';
import { getRestStopCandidates } from './restStops.js';

const roleNames = { admin: 'Администратор', logist: 'Логист', driver: 'Водитель' };
const statusNames = {
    planned: 'Запланирован', in_progress: 'В пути', completed: 'Завершен', cancelled: 'Отменен',
    available: 'Доступен', on_trip: 'В рейсе', repair: 'Ремонт', vacation: 'Отпуск', sick: 'Больничный'
};

const referenceConfig = {
    vehicles: {
        title: 'Автопарк',
        fields: [
            ['plateNumber', 'Госномер', 'text', true], ['make', 'Марка', 'text'], ['model', 'Модель', 'text'],
            ['vehicleType', 'Тип ТС', 'text'], ['capacityKg', 'Грузоподъемность, кг', 'number', true],
            ['volumeM3', 'Объем, м³', 'number', true], ['lengthM', 'Длина, м', 'number'],
            ['widthM', 'Ширина, м', 'number'], ['heightM', 'Высота, м', 'number'],
            ['status', 'Статус', 'select', false, [['available', 'Доступен'], ['repair', 'Ремонт']]], ['notes', 'Примечание', 'textarea']
        ], sortFields: ['plateNumber', 'vehicleType', 'capacityKg', 'status'], columns: [['plateNumber', 'Госномер'], ['vehicleType', 'Тип'], ['capacityKg', 'Грузоподъемность'], ['status', 'Статус']]
    },
    drivers: {
        title: 'Водители',
        fields: [
            ['fullName', 'ФИО', 'text', true], ['licenseNumber', 'Номер ВУ', 'text'],
            ['licenseCategories', 'Категории ВУ через запятую', 'text'], ['experienceYears', 'Стаж, лет', 'number'],
            ['phone', 'Телефон', 'text'], ['userGuid', 'ID учетной записи водителя (необязательно)', 'text'],
            ['status', 'Статус', 'select', false, [['available', 'Доступен'], ['vacation', 'Отпуск'], ['sick', 'Больничный']]],
            ['notes', 'Примечание', 'textarea']
        ], sortFields: ['fullName', 'experienceYears', 'status'], columns: [['fullName', 'ФИО'], ['licenseNumber', 'ВУ'], ['experienceYears', 'Стаж'], ['status', 'Статус']]
    },
    cargo: {
        title: 'Грузы',
        fields: [
            ['name', 'Наименование', 'text', true], ['cargoType', 'Тип груза', 'text'],
            ['weightKg', 'Вес, кг', 'number', true], ['volumeM3', 'Объем, м³', 'number', true],
            ['declaredValue', 'Объявленная стоимость', 'number'], ['specialRequirements', 'Особые условия', 'textarea']
        ], sortFields: ['name', 'weightKg', 'volumeM3'], columns: [['name', 'Груз'], ['cargoType', 'Тип'], ['weightKg', 'Вес, кг'], ['volumeM3', 'Объем, м³']]
    },
    counterparties: {
        title: 'Контрагенты',
        fields: [
            ['kind', 'Тип', 'select', true, [['company', 'Организация'], ['person', 'Физическое лицо']]],
            ['name', 'Наименование / ФИО', 'text', true], ['taxId', 'ИНН / реквизит', 'text'],
            ['contactName', 'Контактное лицо', 'text'], ['phone', 'Телефон', 'text'], ['email', 'Email', 'email'],
            ['address', 'Адрес', 'text'], ['notes', 'Примечание', 'textarea']
        ], sortFields: ['name', 'kind'], columns: [['name', 'Наименование'], ['kind', 'Тип'], ['contactName', 'Контакт'], ['phone', 'Телефон']]
    }
};

const emptyValues = fields => Object.fromEntries(fields.map(([key]) => [key, '']));
const formatDate = value => value ? new Date(value).toLocaleString('ru-RU') : '—';
const toLocalInput = value => {
    const date = value ? new Date(value) : new Date(Date.now() + 60 * 60 * 1000);
    return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};

function LoginPage({ onLogin }) {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);

    const submit = async event => {
        event.preventDefault();
        setBusy(true);
        setError('');
        try {
            const result = await api.post('/auth/login', { email, password });
            setAccessToken(result.data.accessToken);
            onLogin(result.data.user);
        } catch (requestError) {
            setError(requestError.message);
        } finally {
            setBusy(false);
        }
    };

    return <main className="login-wrap">
        <form className="login-card" onSubmit={submit}>
            <div className="brand-mark">L</div>
            <p className="eyebrow">УЧЕТ ГРУЗОПЕРЕВОЗОК</p>
            <h1>Вход в LogiCore</h1>
            <label>Email<input autoComplete="username" type="email" value={email} onChange={event => setEmail(event.target.value)} required /></label>
            <label>Пароль<input autoComplete="current-password" type="password" value={password} onChange={event => setPassword(event.target.value)} required /></label>
            {error && <p className="form-error">{error}</p>}
            <button className="primary wide" disabled={busy}>{busy ? 'Входим…' : 'Войти'}</button>
        </form>
    </main>;
}

function Field({ field, value, onChange, counterpartyOptions = [] }) {
    const [key, label, type, required, options] = field;
    if (type === 'counterparty') return <label>{label}<select required={required} value={value ?? ''} onChange={event => onChange(key, event.target.value)}>
        <option value="">Выберите контрагента…</option>{counterpartyOptions.map(item => <option key={item.guid} value={item.guid}>{item.name}</option>)}
    </select></label>;
    if (type === 'select') return <label>{label}<select required={required} value={value ?? ''} onChange={event => onChange(key, event.target.value)}>
        <option value="">Выберите…</option>{options.map(([option, name]) => <option key={option} value={option}>{name}</option>)}
    </select></label>;
    if (type === 'textarea') return <label>{label}<textarea rows="3" value={value ?? ''} onChange={event => onChange(key, event.target.value)} /></label>;
    return <label>{label}<input type={type} required={required} min={type === 'number' ? '0' : undefined} step={type === 'number' ? '0.01' : undefined} value={value ?? ''} onChange={event => onChange(key, event.target.value)} /></label>;
}

function ReferencePage({ resource, token }) {
    const config = referenceConfig[resource];
    const configFields = resource === 'cargo' ? [['counterpartyGuid', 'Контрагент', 'counterparty', true], ...config.fields] : config.fields;
    const configColumns = resource === 'cargo' ? [['counterpartyGuid', 'Контрагент'], ...config.columns] : config.columns;
    const [items, setItems] = useState([]);
    const [form, setForm] = useState(() => emptyValues(configFields));
    const [editing, setEditing] = useState(null);
    const [search, setSearch] = useState('');
    const [sortBy, setSortBy] = useState('createdAt');
    const [sortOrder, setSortOrder] = useState('DESC');
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const [counterpartyOptions, setCounterpartyOptions] = useState([]);

    const load = useCallback(async () => {
        try {
            const result = await api.get(`/${resource}?limit=100&search=${encodeURIComponent(search)}&sortBy=${encodeURIComponent(sortBy)}&sortOrder=${sortOrder}`);
            setItems(result.data.items);
        } catch (requestError) { setError(requestError.message); }
    }, [resource, search, sortBy, sortOrder, token]);

    useEffect(() => { load(); }, [load]);
    useEffect(() => { setEditing(null); setForm(emptyValues(configFields)); }, [resource]);
    useEffect(() => {
        if (resource === 'cargo') api.get('/counterparties?limit=100').then(result => setCounterpartyOptions(result.data.items)).catch(requestError => setError(requestError.message));
    }, [resource, token]);

    const setField = (key, value) => setForm(current => ({ ...current, [key]: value }));
    const reset = () => { setEditing(null); setForm(emptyValues(configFields)); setError(''); };
    const selectEdit = item => {
        setEditing(item.guid);
        setForm(Object.fromEntries(configFields.map(([key]) => [key,
            key === 'licenseCategories' ? (item[key] || []).join(', ') : item[key] ?? ''
        ])));
        setError('');
    };
    const save = async event => {
        event.preventDefault(); setBusy(true); setError('');
        const values = { ...form };
        for (const [key, , type] of config.fields) {
            if (type === 'number') values[key] = values[key] === '' ? null : Number(values[key]);
            if (key === 'licenseCategories') values[key] = values[key] ? values[key].split(',').map(value => value.trim()).filter(Boolean) : [];
        }
        try {
            if (editing) await api.patch(`/${resource}/${editing}`, values);
            else await api.post(`/${resource}`, values);
            reset(); await load();
        } catch (requestError) { setError(requestError.message); }
        finally { setBusy(false); }
    };
    const archive = async guid => {
        if (!window.confirm('Переместить запись в архив?')) return;
        try { await api.delete(`/${resource}/${guid}`); await load(); }
        catch (requestError) { setError(requestError.message); }
    };

    return <div className="page-grid">
        <section className="panel form-panel">
            <div className="panel-heading"><div><p className="eyebrow">СПРАВОЧНИК</p><h2>{editing ? 'Изменить запись' : `Новая запись: ${config.title.toLowerCase()}`}</h2></div></div>
            <form className="stack-form" onSubmit={save}>
                {configFields.map(field => <Field key={field[0]} field={field} value={form[field[0]]} onChange={setField} counterpartyOptions={counterpartyOptions} />)}
                {error && <p className="form-error">{error}</p>}
                <div className="button-row"><button className="primary" disabled={busy}>{busy ? 'Сохраняем…' : editing ? 'Сохранить' : 'Добавить'}</button>{editing && <button type="button" className="secondary" onClick={reset}>Отмена</button>}</div>
            </form>
        </section>
        <section className="panel table-panel">
            <div className="panel-heading"><div><p className="eyebrow">ДАННЫЕ</p><h2>{config.title}</h2></div><div className="table-tools"><input className="search" placeholder="Поиск" value={search} onChange={event => setSearch(event.target.value)} /><select className="sort-select" aria-label="Сортировка" value={sortBy} onChange={event => setSortBy(event.target.value)}><option value="createdAt">Сначала новые</option>{configColumns.filter(([key]) => config.sortFields.includes(key)).map(([key, title]) => <option key={key} value={key}>{title}</option>)}</select><button className="secondary sort-order" onClick={() => setSortOrder(value => value === 'ASC' ? 'DESC' : 'ASC')}>{sortOrder === 'ASC' ? '↑' : '↓'}</button></div></div>
            {items.length ? <div className="table-scroll"><table><thead><tr>{configColumns.map(([, title]) => <th key={title}>{title}</th>)}<th>Действия</th></tr></thead><tbody>
                {items.map(item => <tr key={item.guid}>{configColumns.map(([key]) => <td key={key}>{key === 'counterpartyGuid' ? item.counterparty?.name || '—' : key === 'status' || key === 'kind' ? statusNames[item[key]] || (item[key] === 'company' ? 'Организация' : item[key]) : key === 'licenseCategories' ? item[key]?.join(', ') : item[key] ?? '—'}</td>)}<td><div className="row-actions"><button className="link-button" onClick={() => selectEdit(item)}>Изменить</button><button className="link-button danger-text" onClick={() => archive(item.guid)}>В архив</button></div></td></tr>)}
            </tbody></table></div> : <div className="empty-state"><span>▤</span><strong>Записей пока нет</strong><small>Добавьте первую запись в форме.</small></div>}
        </section>
    </div>;
}

function UsersPage({ token }) {
    const [users, setUsers] = useState([]);
    const [form, setForm] = useState({ name: '', email: '', role: 'driver', password: '', isActive: true });
    const [editing, setEditing] = useState(null);
    const [error, setError] = useState('');
    const load = useCallback(async () => {
        try { const result = await api.get('/users?limit=100'); setUsers(result.data.items); }
        catch (requestError) { setError(requestError.message); }
    }, [token]);
    useEffect(() => { load(); }, [load]);
    const set = (key, value) => setForm(current => ({ ...current, [key]: value }));
    const reset = () => { setEditing(null); setForm({ name: '', email: '', role: 'driver', password: '', isActive: true }); setError(''); };
    const edit = user => {
        setEditing(user.guid);
        setForm({ name: user.name, email: user.email, role: user.role, password: '', isActive: user.isActive });
        setError('');
    };
    const save = async event => {
        event.preventDefault(); setError('');
        try {
            if (editing) {
                const updates = { name: form.name, email: form.email, role: form.role, isActive: form.isActive };
                if (form.password) updates.password = form.password;
                await api.patch(`/users/${editing}`, updates);
            } else {
                const { isActive, ...newUser } = form;
                await api.post('/users', newUser);
            }
            reset(); await load();
        }
        catch (requestError) { setError(requestError.message); }
    };
    const toggle = async user => {
        const action = user.isActive ? 'Заблокировать' : 'Разблокировать';
        if (!window.confirm(`${action} учётную запись ${user.email}?`)) return;
        try { await api.patch(`/users/${user.guid}`, { isActive: !user.isActive }); await load(); }
        catch (requestError) { setError(requestError.message); }
    };
    return <div className="page-grid">
        <section className="panel form-panel"><p className="eyebrow">ДОСТУП</p><h2>{editing ? 'Изменить учетную запись' : 'Новая учетная запись'}</h2>
            <form className="stack-form" onSubmit={save}>
                <label>Имя<input value={form.name} onChange={event => set('name', event.target.value)} required minLength="2" /></label>
                <label>Email<input type="email" value={form.email} onChange={event => set('email', event.target.value)} required /></label>
                <label>Роль<select value={form.role} onChange={event => set('role', event.target.value)}><option value="driver">Водитель</option><option value="logist">Логист</option><option value="admin">Администратор</option></select></label>
                <label>{editing ? 'Новый пароль (оставьте пустым без изменений)' : 'Временный пароль'}<input type="password" value={form.password} onChange={event => set('password', event.target.value)} minLength="8" maxLength="72" required={!editing} /></label>
                {editing && <label className="checkbox-label"><input type="checkbox" checked={form.isActive} onChange={event => set('isActive', event.target.checked)} /> Учетная запись активна</label>}
                {error && <p className="form-error">{error}</p>}<div className="button-row"><button className="primary">{editing ? 'Сохранить' : 'Создать пользователя'}</button>{editing && <button type="button" className="secondary" onClick={reset}>Отмена</button>}</div>
            </form>
        </section>
        <section className="panel table-panel"><div className="panel-heading"><div><p className="eyebrow">ПОЛЬЗОВАТЕЛИ</p><h2>Учетные записи</h2></div></div>
            <div className="table-scroll"><table><thead><tr><th>Имя</th><th>Email</th><th>Роль</th><th>Состояние</th><th>ID для карточки водителя</th><th></th></tr></thead><tbody>
                {users.map(user => <tr key={user.guid}><td>{user.name}</td><td>{user.email}</td><td><span className="role-tag">{roleNames[user.role]}</span></td><td><span className={`status status-${user.isActive ? 'available' : 'cancelled'}`}>{user.isActive ? 'Активна' : 'Заблокирована'}</span></td><td><button className="link-button" title={user.guid} onClick={() => navigator.clipboard?.writeText(user.guid)?.catch(() => {})}>{user.role === 'driver' ? `${user.guid.slice(0, 8)}… копировать` : '—'}</button></td><td><div className="row-actions"><button className="link-button" onClick={() => edit(user)}>Изменить</button><button className="link-button" onClick={() => toggle(user)}>{user.isActive ? 'Заблокировать' : 'Разблокировать'}</button></div></td></tr>)}
            </tbody></table></div>
        </section>
    </div>;
}

function TripPage({ user, token }) {
    const [trips, setTrips] = useState([]);
    const [selected, setSelected] = useState(null);
    const [references, setReferences] = useState({ vehicles: [], drivers: [], cargo: [], counterparties: [] });
    const [availableCargo, setAvailableCargo] = useState([]);
    const [editing, setEditing] = useState(false);
    const [error, setError] = useState('');
    const [saving, setSaving] = useState(false);
    const [routeLoading, setRouteLoading] = useState(false);
    const [mapMessage, setMapMessage] = useState('');
    const [restStopSuggestions, setRestStopSuggestions] = useState([]);
    const [selectedRestStopPoint, setSelectedRestStopPoint] = useState(null);
    const [nearbyHotels, setNearbyHotels] = useState([]);
    const [hotelSearchLoading, setHotelSearchLoading] = useState(false);
    const [hotelSearchError, setHotelSearchError] = useState('');
    const [hotelSearchDone, setHotelSearchDone] = useState(false);
    const [hotelAddressLookup, setHotelAddressLookup] = useState({ providerPlaceId: '', loading: false, error: '' });
    const hotelSearchCache = React.useRef(new Map());
    const [restStopAddingGuid, setRestStopAddingGuid] = useState('');
    const [restStopActionError, setRestStopActionError] = useState('');
    const [hiddenRestCandidateIds, setHiddenRestCandidateIds] = useState([]);
    const [mapPickEnabled, setMapPickEnabled] = useState(false);
    const [draftMapPoint, setDraftMapPoint] = useState(null);
    const [customStopDraft, setCustomStopDraft] = useState({ address: '', comment: '' });
    const [customStopSaving, setCustomStopSaving] = useState(false);
    const blankForm = () => ({ counterpartyGuid: '', cargoGuid: '', vehicleGuid: '', driverGuid: '', plannedStartAt: toLocalInput(), plannedEndAt: toLocalInput(Date.now() + 2 * 60 * 60 * 1000), originAddress: '', destinationAddress: '', stopsText: '', revenue: '', plannedFuelLiters: '', notes: '' });
    const [form, setForm] = useState(blankForm);
    const [actuals, setActuals] = useState({ actualDistanceKm: '', actualFuelLiters: '' });
    const [expense, setExpense] = useState({ category: 'fuel', amount: '', comment: '' });
    const [uploadFile, setUploadFile] = useState(null);
    const canManage = user.role !== 'driver';
    const restStopCandidates = getRestStopCandidates(selected);
    const visibleRestStopCandidates = restStopCandidates.filter(point => !hiddenRestCandidateIds.includes(point.id));
    const allRestPointsVisible = restStopCandidates.length > 0 && visibleRestStopCandidates.length === restStopCandidates.length;

    const loadTrips = useCallback(async () => {
        try { const result = await api.get('/trips?limit=100'); setTrips(result.data.items); }
        catch (requestError) { setError(requestError.message); }
    }, [token]);
    const loadReferences = useCallback(async () => {
        if (!canManage) return;
        try {
            const values = await Promise.all(['vehicles', 'drivers', 'cargo', 'counterparties'].map(async resource => {
                const result = await api.get(`/${resource}?limit=100`);
                return [resource, result.data.items];
            }));
            setReferences(Object.fromEntries(values));
        } catch (requestError) { setError(requestError.message); }
    }, [canManage, token]);
    useEffect(() => { loadTrips(); loadReferences(); }, [loadTrips, loadReferences]);

    useEffect(() => {
        if (!canManage || !form.counterpartyGuid) { setAvailableCargo([]); return; }
        const query = new URLSearchParams({ limit: '100', counterpartyGuid: form.counterpartyGuid, availableForTrip: 'true' });
        if (editing && selected?.guid) query.set('excludeTripGuid', selected.guid);
        let current = true;
        api.get(`/cargo?${query.toString()}`).then(result => { if (current) setAvailableCargo(result.data.items); })
            .catch(requestError => { if (current) setError(requestError.message); });
        return () => { current = false; };
    }, [canManage, form.counterpartyGuid, editing, selected?.guid, token]);

    const set = (key, value) => setForm(current => ({ ...current, [key]: value }));
    const selectTrip = async trip => {
        setError(''); setMapMessage(''); setRestStopSuggestions([]); setSelectedRestStopPoint(null); setNearbyHotels([]); setHotelSearchDone(false); setHotelSearchError(''); setHiddenRestCandidateIds([]); setMapPickEnabled(false); setDraftMapPoint(null); setRestStopActionError(''); setEditing(false);
        try { const result = await api.get(`/trips/${trip.guid}`); setSelected(result.data.item); setActuals({ actualDistanceKm: result.data.item.actualDistanceKm ?? '', actualFuelLiters: result.data.item.actualFuelLiters ?? '' }); }
        catch (requestError) { setError(requestError.message); }
    };
    const startEdit = trip => {
        setSelectedRestStopPoint(null); setNearbyHotels([]); setHotelSearchDone(false); setHiddenRestCandidateIds([]); setMapPickEnabled(false); setDraftMapPoint(null);
        setSelected(trip); setEditing(true);
        setForm({
            counterpartyGuid: trip.counterpartyGuid, cargoGuid: trip.cargoGuid, vehicleGuid: trip.vehicleGuid, driverGuid: trip.driverGuid,
            plannedStartAt: toLocalInput(trip.plannedStartAt), plannedEndAt: toLocalInput(trip.plannedEndAt),
            originAddress: trip.originAddress, destinationAddress: trip.destinationAddress,
            stopsText: trip.stops?.filter(stop => ['waypoint', 'rest'].includes(stop.stopType)).map(stop => stop.address).join('\n') || '',
            revenue: trip.revenue ?? '', plannedFuelLiters: trip.plannedFuelLiters ?? '', notes: trip.notes ?? ''
        });
    };
    const saveTrip = async event => {
        event.preventDefault(); setSaving(true); setError('');
        const savedStops = (selected?.stops || []).filter(stop => ['waypoint', 'rest'].includes(stop.stopType));
        const editedStopAddresses = form.stopsText.split('\n').map(address => address.trim()).filter(Boolean);
        const body = {
            counterpartyGuid: form.counterpartyGuid, cargoGuid: form.cargoGuid, vehicleGuid: form.vehicleGuid, driverGuid: form.driverGuid,
            plannedStartAt: new Date(form.plannedStartAt).toISOString(), plannedEndAt: new Date(form.plannedEndAt).toISOString(),
            origin: { address: form.originAddress }, destination: { address: form.destinationAddress },
            stops: editedStopAddresses.map((address, index) => {
                const oldStop = savedStops[index];
                const preserveCoordinates = oldStop && address === oldStop.address;
                return {
                    address,
                    ...(oldStop?.name ? { name: oldStop.name } : {}),
                    ...(oldStop?.comment ? { comment: oldStop.comment } : {}),
                    ...(oldStop?.stopType ? { stopType: oldStop.stopType } : {}),
                    ...(oldStop ? { isSuggested: oldStop.isSuggested, providerPlaceId: oldStop.providerPlaceId } : {}),
                    ...(preserveCoordinates ? { latitude: oldStop.latitude, longitude: oldStop.longitude } : {})
                };
            }),
            revenue: form.revenue === '' ? null : Number(form.revenue), plannedFuelLiters: form.plannedFuelLiters === '' ? null : Number(form.plannedFuelLiters), notes: form.notes
        };
        try {
            const result = editing ? await api.patch(`/trips/${selected.guid}`, body) : await api.post('/trips', body);
            setSelected(result.data.item); setEditing(false); setForm(blankForm()); await loadTrips();
        } catch (requestError) { setError(requestError.message); }
        finally { setSaving(false); }
    };
    const action = async (label, fn) => {
        setError('');
        try { const result = await fn(); if (result?.data?.item) setSelected(result.data.item); await loadTrips(); }
        catch (requestError) { setError(requestError.message); }
    };
    const calculateRoute = async () => {
        if (!selected) return;
        setRouteLoading(true); setError(''); setMapMessage(''); setRestStopSuggestions([]); setSelectedRestStopPoint(null); setNearbyHotels([]); setHotelSearchDone(false); setHiddenRestCandidateIds([]); setMapPickEnabled(false); setDraftMapPoint(null); setRestStopActionError(''); hotelSearchCache.current.clear();
        try {
            const result = await api.post(`/trips/${selected.guid}/route`);
            setSelected(result.data.item);
            setRestStopSuggestions(result.data.restStopSuggestions || []);
            setMapMessage(result.data.warning || (Number(result.data.item.plannedDurationMinutes) > 24 * 60 ? 'Маршрут рассчитан. Нажмите на точку отдыха на карте, чтобы найти гостиницы поблизости.' : 'Маршрут рассчитан. Проверьте его на карте.'));
            await loadTrips();
        } catch (requestError) { setError(requestError.message); }
        finally { setRouteLoading(false); }
    };
    const confirmRestStop = async suggestion => {
        setRestStopActionError(''); setRestStopAddingGuid(suggestion.providerPlaceId);
        try {
            const result = await api.post(`/trips/${selected.guid}/rest-stops`, {
                providerPlaceId: suggestion.providerPlaceId,
                name: suggestion.name,
                address: suggestion.address,
                latitude: suggestion.latitude,
                longitude: suggestion.longitude
            });
            setSelected(result.data.item);
            setRestStopSuggestions(current => current.filter(item => item.providerPlaceId !== suggestion.providerPlaceId));
            setSelectedRestStopPoint(null); setNearbyHotels([]); setHotelSearchDone(false);
            setMapMessage('Гостиница добавлена как остановка и отмечена на карте. Перестройте маршрут, чтобы линия пути прошла через неё.');
            await loadTrips();
        } catch (requestError) { setRestStopActionError(requestError.message); }
        finally { setRestStopAddingGuid(''); }
    };
    const removeRestStop = async stop => {
        if (!window.confirm(`Убрать точку «${stop.name || stop.address}» из рейса?`)) return;
        setRestStopActionError('');
        try {
            const result = await api.delete(`/trips/${selected.guid}/rest-stops/${stop.guid}`);
            setSelected(result.data.item);
            setMapMessage('Точка удалена из рейса. Перестройте маршрут, чтобы обновить его расчёт.');
            await loadTrips();
        } catch (requestError) { setRestStopActionError(requestError.message); }
    };
    const saveCustomRestStop = async event => {
        event.preventDefault();
        setCustomStopSaving(true); setRestStopActionError('');
        try {
            const body = draftMapPoint
                ? { ...draftMapPoint, comment: customStopDraft.comment }
                : { address: customStopDraft.address, comment: customStopDraft.comment };
            const result = await api.post(`/trips/${selected.guid}/rest-stops/custom`, body);
            setSelected(result.data.item); setDraftMapPoint(null); setMapPickEnabled(false); setCustomStopDraft({ address: '', comment: '' });
            setMapMessage('Пользовательская точка добавлена и отмечена на карте. Перестройте маршрут для обновления линии пути.');
            await loadTrips();
        } catch (requestError) { setRestStopActionError(requestError.message); }
        finally { setCustomStopSaving(false); }
    };
    const searchHotelsAtRestPoint = async point => {
        setSelectedRestStopPoint(point); setNearbyHotels([]); setHotelSearchError(''); setHotelSearchDone(false); setHotelAddressLookup({ providerPlaceId: '', loading: false, error: '' });
        const cacheKey = `${selected.guid}:${point.id}`;
        if (hotelSearchCache.current.has(cacheKey)) {
            setNearbyHotels(hotelSearchCache.current.get(cacheKey)); setHotelSearchDone(true); return;
        }
        setHotelSearchLoading(true);
        try {
            const result = await api.post(`/trips/${selected.guid}/rest-stops/search`, { progress: point.progress });
            const places = result.data.places || [];
            hotelSearchCache.current.set(cacheKey, places);
            setNearbyHotels(places); setHotelSearchDone(true);
        } catch (requestError) { setHotelSearchError(requestError.message); }
        finally { setHotelSearchLoading(false); }
    };
    const lookupHotelAddress = async place => {
        setHotelAddressLookup({ providerPlaceId: place.providerPlaceId, loading: true, error: '' });
        try {
            const result = await api.post(`/trips/${selected.guid}/rest-stops/address`, { latitude: place.latitude, longitude: place.longitude });
            if (result.data.address) {
                setNearbyHotels(current => current.map(item => item.providerPlaceId === place.providerPlaceId ? { ...item, address: result.data.address } : item));
                const cacheKey = `${selected.guid}:${selectedRestStopPoint?.id}`;
                const cached = hotelSearchCache.current.get(cacheKey);
                if (cached) hotelSearchCache.current.set(cacheKey, cached.map(item => item.providerPlaceId === place.providerPlaceId ? { ...item, address: result.data.address } : item));
                setHotelAddressLookup({ providerPlaceId: place.providerPlaceId, loading: false, error: '' });
            } else {
                setHotelAddressLookup({ providerPlaceId: place.providerPlaceId, loading: false, error: 'Ближайший адрес не найден.' });
            }
        } catch (requestError) {
            setHotelAddressLookup({ providerPlaceId: place.providerPlaceId, loading: false, error: requestError.message });
        }
    };
    const toggleRestPointVisibility = pointId => setHiddenRestCandidateIds(current => current.includes(pointId)
        ? current.filter(id => id !== pointId)
        : [...current, pointId]);
    const toggleAllRestPoints = () => {
        const pointIds = restStopCandidates.map(point => point.id);
        setHiddenRestCandidateIds(current => allRestPointsVisible
            ? [...new Set([...current, ...pointIds])]
            : current.filter(id => !pointIds.includes(id)));
    };
    const cancelTrip = trip => window.confirm(`Отменить рейс ${trip.tripNumber}?`) && action('cancel', () => api.delete(`/trips/${trip.guid}`));
    const markStopArrived = stop => action('checkpoint', () => api.post(`/trips/${selected.guid}/checkpoints`, { stopGuid: stop.guid, comment: `Прибытие: ${stop.address}` }));
    const uploadAttachment = async event => {
        event.preventDefault();
        if (!uploadFile) return;
        setError('');
        try {
            const body = new FormData(); body.append('file', uploadFile);
            const result = await api.request(`/trips/${selected.guid}/attachments`, { method: 'POST', body });
            setSelected(result.data.item ? { ...selected, attachments: [...(selected.attachments || []), result.data.item] } : selected);
            setUploadFile(null); event.target.reset();
        } catch (requestError) { setError(requestError.message); }
    };
    const downloadAttachment = async attachment => {
        try {
            const blob = await api.download(`/trips/${selected.guid}/attachments/${attachment.guid}`);
            const url = URL.createObjectURL(blob); const link = document.createElement('a');
            link.href = url; link.download = attachment.fileName; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
        } catch (requestError) { setError(requestError.message); }
    };
    const saveActuals = () => {
        const values = {};
        if (actuals.actualDistanceKm !== '') values.actualDistanceKm = Number(actuals.actualDistanceKm);
        if (actuals.actualFuelLiters !== '') values.actualFuelLiters = Number(actuals.actualFuelLiters);
        if (!Object.keys(values).length) {
            setError('Введите фактический пробег и/или расход топлива.');
            return;
        }
        return action('actuals', () => api.patch(`/trips/${selected.guid}/actuals`, values));
    };
    const completeTrip = () => {
        if (!window.confirm('Завершить текущий рейс? После подтверждения транспорт и водитель будут освобождены.')) return;
        if (actuals.actualDistanceKm === '' || actuals.actualFuelLiters === '') {
            setError('Заполните фактический пробег и расход топлива перед завершением рейса.');
            return;
        }
        return action('complete', async () => {
        await api.patch(`/trips/${selected.guid}/actuals`, { actualDistanceKm: Number(actuals.actualDistanceKm), actualFuelLiters: Number(actuals.actualFuelLiters) });
        return api.post(`/trips/${selected.guid}/complete`);
        });
    };
    const addExpense = async event => {
        event.preventDefault();
        await action('expense', () => api.post(`/trips/${selected.guid}/expenses`, { ...expense, amount: Number(expense.amount) }));
        setExpense({ category: 'fuel', amount: '', comment: '' });
    };
    const setActual = (key, value) => setActuals(current => ({ ...current, [key]: value }));

    return <div className="trip-layout">
        <section className="panel trip-list-panel">
            <div className="panel-heading"><div><p className="eyebrow">ДИСПЕТЧЕРИЗАЦИЯ</p><h2>Рейсы</h2></div>{canManage && <button className="primary" onClick={() => { setSelected(null); setEditing(false); setForm(blankForm()); }}>Новый рейс</button>}</div>
            {error && <p className="form-error global-error">{error}</p>}
            <div className="trip-list">{trips.map(trip => <button key={trip.guid} className={`trip-row ${selected?.guid === trip.guid ? 'selected' : ''}`} onClick={() => selectTrip(trip)}>
                <span className={`status status-${trip.status}`}>{statusNames[trip.status]}</span><strong>{trip.tripNumber}</strong><span>{trip.originAddress} → {trip.destinationAddress}</span><small>{formatDate(trip.plannedStartAt)} · {trip.driver?.fullName || 'Водитель не указан'}</small>
            </button>)}{!trips.length && <div className="empty-state"><strong>Рейсов пока нет</strong><small>После создания они появятся здесь.</small></div>}</div>
        </section>
        <section className="panel trip-detail-panel">
            {canManage && (!selected || editing) ? <>
                <p className="eyebrow">ПЛАНИРОВАНИЕ</p><h2>{editing ? `Изменить ${selected.tripNumber}` : 'Новый рейс'}</h2>
                <form className="stack-form trip-form" onSubmit={saveTrip}>
                    <label>Контрагент<select required value={form.counterpartyGuid} onChange={event => setForm(current => ({ ...current, counterpartyGuid: event.target.value, cargoGuid: '' }))}><option value="">Выберите контрагента</option>{references.counterparties.map(item => <option key={item.guid} value={item.guid}>{item.name}</option>)}</select></label>
                    <label>Груз<select required value={form.cargoGuid} onChange={event => set('cargoGuid', event.target.value)} disabled={!form.counterpartyGuid}><option value="">{form.counterpartyGuid ? 'Выберите свободный груз' : 'Сначала выберите контрагента'}</option>{availableCargo.map(item => <option key={item.guid} value={item.guid}>{item.name} · {item.weightKg} кг</option>)}</select>{form.counterpartyGuid && availableCargo.length === 0 && <small>Свободных грузов у этого контрагента нет. Создайте груз в справочнике.</small>}</label>
                    <div className="form-row"><label>Транспортное средство<select required value={form.vehicleGuid} onChange={event => set('vehicleGuid', event.target.value)}><option value="">Выберите ТС</option>{references.vehicles.filter(item => item.status === 'available' || item.guid === form.vehicleGuid).map(item => <option key={item.guid} value={item.guid}>{item.plateNumber} · {statusNames[item.status]}</option>)}</select></label>
                    <label>Водитель<select required value={form.driverGuid} onChange={event => set('driverGuid', event.target.value)}><option value="">Выберите водителя</option>{references.drivers.filter(item => item.status === 'available' || item.guid === form.driverGuid).map(item => <option key={item.guid} value={item.guid}>{item.fullName} · {statusNames[item.status]}</option>)}</select></label></div>
                    <div className="form-row"><label>Начало<input required type="datetime-local" value={form.plannedStartAt} onChange={event => set('plannedStartAt', event.target.value)} /></label><label>Окончание<input required type="datetime-local" value={form.plannedEndAt} onChange={event => set('plannedEndAt', event.target.value)} /></label></div>
                    <div className="form-row"><label>Погрузка<input required value={form.originAddress} onChange={event => set('originAddress', event.target.value)} /></label><label>Разгрузка<input required value={form.destinationAddress} onChange={event => set('destinationAddress', event.target.value)} /></label></div>
                    <label>Промежуточные точки, по одной на строку<textarea rows="2" value={form.stopsText} onChange={event => set('stopsText', event.target.value)} /></label>
                    <div className="form-row"><label>Выручка<input type="number" min="0" step="0.01" value={form.revenue} onChange={event => set('revenue', event.target.value)} /></label><label>План топлива, л<input type="number" min="0" step="0.01" value={form.plannedFuelLiters} onChange={event => set('plannedFuelLiters', event.target.value)} /></label></div>
                    <label>Примечание<textarea rows="2" value={form.notes} onChange={event => set('notes', event.target.value)} /></label>
                    {error && <p className="form-error">{error}</p>}<div className="button-row"><button className="primary" disabled={saving}>{saving ? 'Сохраняем…' : 'Сохранить рейс'}</button>{editing && <button type="button" className="secondary" onClick={() => setEditing(false)}>Отмена</button>}</div>
                </form>
            </> : selected ? <>
                <div className="panel-heading"><div><p className="eyebrow">КАРТОЧКА РЕЙСА</p><h2>{selected.tripNumber}</h2></div><span className={`status status-${selected.status}`}>{statusNames[selected.status]}</span></div>
                <div className="route-card"><span className="route-dot start-dot" /><div><small>ПОГРУЗКА</small><strong>{selected.originAddress}</strong></div><span className="route-line" /><span className="route-dot end-dot" /><div><small>РАЗГРУЗКА</small><strong>{selected.destinationAddress}</strong></div></div>
                <details className="trip-waypoints"><summary>Города и точки маршрута ({(selected.stops || []).filter(stop => !['origin', 'destination'].includes(stop.stopType)).length})</summary><ol>{(selected.stops || []).filter(stop => !['origin', 'destination'].includes(stop.stopType)).map(stop => <li key={stop.guid}><div><strong>{stop.name || stop.address}</strong><small>{stop.stopType === 'rest' ? (stop.isSuggested ? 'Гостиница' : 'Своя точка отдыха') : 'Промежуточная точка'} · {stop.address}</small>{stop.comment && <small>Комментарий: {stop.comment}</small>}</div>{canManage && selected.status === 'planned' && stop.stopType === 'rest' && <button className="link-button" onClick={() => removeRestStop(stop)}>Убрать</button>}</li>)}</ol></details>
                {canManage && selected.status === 'planned' && <div className="map-controls"><button className="primary" disabled={routeLoading} onClick={calculateRoute}>{routeLoading ? 'Рассчитываем маршрут…' : selected.routeGeometry && selected.routeCalculatedAt ? 'Перестроить маршрут' : 'Построить маршрут'}</button><button className="secondary" onClick={() => { setMapPickEnabled(current => !current); setDraftMapPoint(null); }}>{mapPickEnabled ? 'Отменить выбор на карте' : 'Добавить свою точку на карте'}</button>{mapPickEnabled && <p className="map-message">Щёлкните по нужному месту на карте, затем добавьте комментарий.</p>}{mapMessage && <p className="map-message">{mapMessage}</p>}</div>}
                <RouteMap trip={selected} suggestions={[...restStopSuggestions, ...nearbyHotels]} restStopCandidates={canManage && selected.status === 'planned' ? visibleRestStopCandidates : []} selectedRestStopPoint={selectedRestStopPoint} onSelectRestStopPoint={searchHotelsAtRestPoint} mapPickEnabled={mapPickEnabled} draftMapPoint={draftMapPoint} onMapPick={point => { setDraftMapPoint(point); setCustomStopDraft(current => ({ ...current, address: '' })); setMapPickEnabled(false); }} />
                {canManage && selected.status === 'planned' && <form className="custom-stop-form" onSubmit={saveCustomRestStop}><h3>Добавить свою точку отдыха</h3><p>{draftMapPoint ? `Выбраны координаты: ${draftMapPoint.latitude.toFixed(5)}, ${draftMapPoint.longitude.toFixed(5)}.` : 'Укажите адрес или выберите точку на карте.'}</p><label>Адрес<input value={customStopDraft.address} onChange={event => { setDraftMapPoint(null); setCustomStopDraft(current => ({ ...current, address: event.target.value })); }} placeholder="Город, улица, дом" /></label><label>Комментарий<textarea required maxLength="500" value={customStopDraft.comment} onChange={event => setCustomStopDraft(current => ({ ...current, comment: event.target.value }))} placeholder="Зачем нужна остановка или что важно учесть" /></label>{restStopActionError && <p className="form-error">{restStopActionError}</p>}<button className="secondary" disabled={customStopSaving || (!draftMapPoint && !customStopDraft.address.trim())}>{customStopSaving ? 'Добавляем…' : 'Добавить свою точку'}</button></form>}
                {selected.plannedDurationMinutes && <p className="route-summary">Расчетное время в пути: {Math.floor(selected.plannedDurationMinutes / 60)} ч {selected.plannedDurationMinutes % 60} мин · Расстояние: {selected.plannedDistanceKm} км</p>}
                {selected.routeGeometry && !selected.routeCalculatedAt && <p className="map-message">Показана последняя построенная линия. Она может не учитывать добавленные или удалённые остановки — перестройте маршрут.</p>}
                {restStopCandidates.length > 0 && canManage && selected.status === 'planned' && <div className="rest-suggestions"><h3>Гостиницы у точки отдыха</h3><p>Нажмите на пронумерованную точку на карте или выберите остановку. Поиск выполняется в радиусе 2 км и только после выбора точки.</p><div className="rest-points-toolbar"><span>Показывать все расчётные точки</span><button type="button" role="switch" aria-checked={allRestPointsVisible} aria-label="Показывать все расчётные точки отдыха" className={`rest-toggle${allRestPointsVisible ? ' checked' : ''}`} onClick={toggleAllRestPoints}><span /></button></div><div className="rest-point-list">{restStopCandidates.map(point => { const visible = !hiddenRestCandidateIds.includes(point.id); return <div className="rest-point-row" key={point.id}><button className={`rest-point-button${selectedRestStopPoint?.id === point.id ? ' active' : ''}`} onClick={() => searchHotelsAtRestPoint(point)}>Точка {point.elapsedHours} ч · примерно {point.routeKm} км</button><button type="button" role="switch" aria-checked={visible} aria-label={`${visible ? 'Скрыть' : 'Показать'} расчётную точку ${point.elapsedHours} часов`} title={visible ? 'Точка отображается на карте' : 'Точка скрыта с карты'} className={`rest-toggle${visible ? ' checked' : ''}`} onClick={() => toggleRestPointVisibility(point.id)}><span /></button></div>; })}</div>{selectedRestStopPoint && <><h4>Точка после ~{selectedRestStopPoint.elapsedHours} ч пути</h4>{hotelSearchLoading && <p>Ищем гостиницы в радиусе 2 км…</p>}{hotelSearchError && <p className="form-error">{hotelSearchError}</p>}{hotelSearchDone && nearbyHotels.length === 0 && <p>В этом радиусе гостиницы не найдены. Выберите другую точку или добавьте остановку вручную.</p>}{nearbyHotels.map(suggestion => <article className="rest-suggestion" key={suggestion.providerPlaceId}><div><strong>{suggestion.name}</strong><small>{suggestion.address || 'Адрес не указан в данных гостиницы'} · {suggestion.category}{suggestion.distanceMeters !== null ? ` · ${Math.round(suggestion.distanceMeters)} м` : ''}</small>{!suggestion.address && <div className="address-lookup"><button type="button" className="link-button" disabled={hotelAddressLookup.loading && hotelAddressLookup.providerPlaceId === suggestion.providerPlaceId} onClick={() => lookupHotelAddress(suggestion)}>{hotelAddressLookup.loading && hotelAddressLookup.providerPlaceId === suggestion.providerPlaceId ? 'Ищем ближайший адрес…' : 'Уточнить ближайший адрес'}</button>{hotelAddressLookup.providerPlaceId === suggestion.providerPlaceId && hotelAddressLookup.error && <small className="form-error">{hotelAddressLookup.error}</small>}</div>}</div><button className="secondary" disabled={restStopAddingGuid === suggestion.providerPlaceId} onClick={() => confirmRestStop(suggestion)}>{restStopAddingGuid === suggestion.providerPlaceId ? 'Добавляем…' : 'Добавить в рейс'}</button></article>)}</>}{restStopActionError && <p className="form-error">{restStopActionError}</p>}</div>}
                <div className="detail-grid"><Detail label="Контрагент" value={selected.counterparty?.name} /><Detail label="Груз" value={`${selected.cargo?.name || '—'} · ${selected.cargo?.weightKg || 0} кг`} /><Detail label="ТС" value={selected.vehicle?.plateNumber} /><Detail label="Водитель" value={selected.driver?.fullName} /><Detail label="Начало по плану" value={formatDate(selected.plannedStartAt)} /><Detail label="Окончание по плану" value={formatDate(selected.plannedEndAt)} /><Detail label="Плановый пробег" value={selected.plannedDistanceKm ? `${selected.plannedDistanceKm} км` : 'Не рассчитан'} /><Detail label="Выручка" value={selected.revenue ? `${selected.revenue} ₽` : '—'} /></div>
                {canManage && selected.status === 'planned' && <div className="button-row detail-actions"><button className="secondary" onClick={() => startEdit(selected)}>Изменить рейс</button><button className="danger" onClick={() => cancelTrip(selected)}>Отменить рейс</button></div>}
                {selected.status === 'planned' && <button className="primary" onClick={() => window.confirm('Начать этот рейс?') && action('start', () => api.post(`/trips/${selected.guid}/start`))}>Начать рейс</button>}
                {selected.status === 'in_progress' && <div className="driver-work">
                    <h3>Фактические данные</h3><div className="form-row"><label>Пробег, км<input type="number" min="0" step="0.01" value={actuals.actualDistanceKm} onChange={event => setActual('actualDistanceKm', event.target.value)} /></label><label>Топливо, л<input type="number" min="0" step="0.01" value={actuals.actualFuelLiters} onChange={event => setActual('actualFuelLiters', event.target.value)} /></label></div>
                    <button className="secondary" onClick={saveActuals}>Сохранить показатели</button>
                    <button className="secondary" onClick={() => action('checkpoint', () => api.post(`/trips/${selected.guid}/checkpoints`, { comment: 'Отметка водителя' }))}>Отметить контрольную точку</button>
                    {!!selected.stops?.length && <div className="stop-checkpoints"><h3>Точки маршрута</h3>{selected.stops.map(stop => <div className="checkpoint-row" key={stop.guid}><span>{stop.name || stop.address}<small>{stop.actualArrivalAt ? `Прибытие: ${formatDate(stop.actualArrivalAt)}` : 'Не отмечено'}</small></span>{!stop.actualArrivalAt && <button className="secondary" onClick={() => markStopArrived(stop)}>Прибыл</button>}</div>)}</div>}
                    <form className="expense-form" onSubmit={addExpense}><h3>Добавить расход</h3><div className="form-row"><label>Категория<select value={expense.category} onChange={event => setExpense(current => ({ ...current, category: event.target.value }))}><option value="fuel">Топливо</option><option value="repair">Ремонт</option><option value="toll">Платная дорога</option><option value="other">Другое</option></select></label><label>Сумма, ₽<input type="number" min="0.01" step="0.01" required value={expense.amount} onChange={event => setExpense(current => ({ ...current, amount: event.target.value }))} /></label></div><label>Комментарий<input value={expense.comment} onChange={event => setExpense(current => ({ ...current, comment: event.target.value }))} /></label><button className="secondary">Сохранить расход</button></form>
                    <button className="primary" onClick={completeTrip}>Завершить рейс</button>
                    <form className="expense-form" onSubmit={uploadAttachment}><h3>Чеки и документы</h3><label>Файл PDF/JPEG/PNG/WebP, до 5 МБ<input type="file" accept="application/pdf,image/jpeg,image/png,image/webp" onChange={event => setUploadFile(event.target.files?.[0] || null)} /></label><button className="secondary" disabled={!uploadFile}>Загрузить файл</button></form>
                </div>}
                {!!selected.attachments?.length && <div className="history"><h3>Вложения рейса</h3>{selected.attachments.map(item => <p key={item.guid}><button className="link-button" onClick={() => downloadAttachment(item)}>{item.fileName}</button> · {(Number(item.fileSize) / 1024).toFixed(0)} КБ</p>)}</div>}
                {!!selected.expenses?.length && <div className="history"><h3>Расходы</h3>{selected.expenses.map(item => <p key={item.guid}>{item.category} · {item.amount} ₽ · {formatDate(item.spentAt)}</p>)}</div>}
                {!!selected.events?.length && <div className="history"><h3>История</h3>{selected.events.map(item => <p key={item.guid}>{formatDate(item.createdAt)} · {item.eventType} · {item.actor?.name || ''}</p>)}</div>}
            </> : <div className="empty-detail"><div className="empty-icon">↗</div><h2>{canManage ? 'Выберите рейс или создайте новый' : 'Ваши рейсы'}</h2><p>Маршрут, назначенные ресурсы и ход выполнения будут доступны в карточке рейса.</p></div>}
        </section>
    </div>;
}

function Detail({ label, value }) {
    return <div className="detail-item"><small>{label}</small><strong>{value || '—'}</strong></div>;
}

function Dashboard({ user }) {
    return <section className="dashboard-page">
        <div className="welcome-card welcome-art" aria-hidden="true"><svg viewBox="0 0 1200 260" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="route-gradient" x1="0" x2="1"><stop offset="0" stopColor="#39b89a"/><stop offset=".52" stopColor="#7068df"/><stop offset="1" stopColor="#a48bea"/></linearGradient><pattern id="route-grid" width="36" height="36" patternUnits="userSpaceOnUse"><path d="M 36 0 L 0 0 0 36" fill="none" stroke="#7c79cf" strokeOpacity=".09" strokeWidth="1"/></pattern></defs><rect width="1200" height="260" fill="url(#route-grid)"/><path className="art-route-shadow" d="M-30 205 C120 205 125 82 275 120 S440 228 575 150 738 43 850 110 1020 230 1230 52"/><path className="art-route-line" d="M-30 205 C120 205 125 82 275 120 S440 228 575 150 738 43 850 110 1020 230 1230 52"/><circle className="art-node" cx="130" cy="150" r="8"/><circle className="art-node" cx="275" cy="120" r="8"/><circle className="art-node" cx="575" cy="150" r="8"/><circle className="art-node" cx="850" cy="110" r="8"/><circle className="art-node art-node-accent" cx="1080" cy="142" r="11"/></svg><span className="art-orb orb-a"/><span className="art-orb orb-b"/><span className="art-orb orb-c"/></div>{user.role !== 'driver' && <ManagerKpis />}
    </section>;
}

const isoDay = date => date.toISOString().slice(0, 10);
function ManagerKpis() {
    const [stats, setStats] = useState(null);
    const [error, setError] = useState('');
    useEffect(() => { api.get('/reports/dashboard').then(result => setStats(result.data.summary)).catch(requestError => setError(requestError.message)); }, []);
    if (error) return <p className="form-error">{error}</p>;
    if (!stats) return <div className="kpi-card">Загружаем показатели…</div>;
    const values = [['Рейсов за месяц', stats.totalTrips], ['В пути', stats.activeTrips], ['Завершено', stats.completedTrips], ['Выручка', `${Number(stats.totalRevenue).toLocaleString('ru-RU')} ₽`], ['Расходы', `${Number(stats.totalExpenses).toLocaleString('ru-RU')} ₽`], ['Прибыль', `${Number(stats.profit).toLocaleString('ru-RU')} ₽`]];
    return <><div className="kpi-grid">{values.map(([label, value]) => <div className="kpi-card" key={label}><small>{label}</small><strong>{value}</strong></div>)}</div><p className="dashboard-period">Сводка за текущий месяц. Для другого периода откройте «Отчёты».</p></>;
}

function ReportsPage() {
    const now = new Date();
    const [period, setPeriod] = useState({ from: isoDay(new Date(now.getFullYear(), now.getMonth(), 1)), to: isoDay(now) });
    const [report, setReport] = useState(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const query = () => `from=${encodeURIComponent(new Date(`${period.from}T00:00:00`).toISOString())}&to=${encodeURIComponent(new Date(`${period.to}T23:59:59.999`).toISOString())}`;
    const load = async event => {
        event?.preventDefault(); setBusy(true); setError('');
        try { const result = await api.get(`/reports/trips?${query()}`); setReport(result.data); }
        catch (requestError) { setError(requestError.message); }
        finally { setBusy(false); }
    };
    useEffect(() => { load(); }, []);
    const exportReport = async extension => {
        setError('');
        try { const blob = await api.download(`/reports/trips.${extension}?${query()}`); const url = URL.createObjectURL(blob); const link = document.createElement('a'); link.href = url; link.download = `logicore-trips.${extension}`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); }
        catch (requestError) { setError(requestError.message); }
    };
    const totals = report?.summary;
    return <section className="reports-page">
        <div className="reports-heading"><div><p className="eyebrow">АНАЛИТИКА</p><h1>Отчёты по рейсам</h1></div><div className="button-row"><button className="secondary" onClick={() => exportReport('xlsx')}>Скачать XLSX</button><button className="secondary" onClick={() => exportReport('pdf')}>Скачать PDF</button></div></div>
        <form className="panel report-filters" onSubmit={load}><label>С даты<input type="date" required value={period.from} onChange={event => setPeriod(value => ({ ...value, from: event.target.value }))} /></label><label>По дату<input type="date" required value={period.to} onChange={event => setPeriod(value => ({ ...value, to: event.target.value }))} /></label><button className="primary" disabled={busy}>{busy ? 'Загружаем…' : 'Показать'}</button></form>
        {error && <p className="form-error">{error}</p>}
        {totals && <div className="kpi-grid report-kpis">{[['Рейсы', totals.totalTrips], ['Запланированы', totals.plannedTrips], ['В пути', totals.activeTrips], ['Завершены', totals.completedTrips], ['Выручка', `${Number(totals.totalRevenue).toLocaleString('ru-RU')} ₽`], ['Расходы', `${Number(totals.totalExpenses).toLocaleString('ru-RU')} ₽`], ['Прибыль', `${Number(totals.profit).toLocaleString('ru-RU')} ₽`], ['Пробег', `${Number(totals.actualDistanceKm).toLocaleString('ru-RU')} км`]].map(([label, value]) => <div className="kpi-card" key={label}><small>{label}</small><strong>{value}</strong></div>)}</div>}
        <div className="panel table-panel report-table"><div className="table-scroll"><table><thead><tr><th>Рейс</th><th>Статус</th><th>Дата</th><th>Контрагент</th><th>Груз</th><th>ТС</th><th>Водитель</th><th>Пробег, км</th><th>Выручка</th><th>Расходы</th><th>Прибыль</th></tr></thead><tbody>{report?.items.map(item => <tr key={item.guid}><td>{item.tripNumber}</td><td>{statusNames[item.status]}</td><td>{formatDate(item.plannedStartAt)}</td><td>{item.counterparty?.name || '—'}</td><td>{item.cargo?.name || '—'}</td><td>{item.vehicle?.plateNumber || '—'}</td><td>{item.driver?.fullName || '—'}</td><td>{item.actualDistanceKm ?? '—'}</td><td>{item.revenue ?? '—'}</td><td>{item.expenseTotal}</td><td>{item.profit}</td></tr>)}</tbody></table>{report && !report.items.length && <div className="empty-state"><strong>За этот период рейсов нет</strong></div>}</div></div>
    </section>;
}

const navigation = [
    { key: 'reports', title: 'Отчёты', icon: '▤', managers: true },
    { key: 'dashboard', title: 'Дашборд', icon: '◫' },
    { key: 'trips', title: 'Рейсы', icon: '↗' },
    { key: 'cargo', title: 'Грузы', icon: '▦', managers: true },
    { key: 'vehicles', title: 'Автопарк', icon: '▣', managers: true },
    { key: 'drivers', title: 'Водители', icon: '♙', managers: true },
    { key: 'counterparties', title: 'Контрагенты', icon: '◉', managers: true },
    { key: 'users', title: 'Пользователи', icon: '♧', admin: true }
];

export default function App() {
    const [user, setUser] = useState(null);
    const [page, setPage] = useState('dashboard');
    const [loading, setLoading] = useState(true);
    const [authError, setAuthError] = useState('');

    useEffect(() => {
        let active = true;
        api.post('/auth/refresh').then(result => {
            setAccessToken(result.data.accessToken);
            return api.get('/auth/me');
        }).then(result => { if (active) setUser(result.data.user); })
            .catch(error => { if (error.status !== 401 && active) setAuthError(error.message); })
            .finally(() => { if (active) setLoading(false); });
        return () => { active = false; };
    }, []);

    const logout = async () => {
        try { await api.post('/auth/logout'); } catch { /* clear the local session even if the API is unavailable */ }
        setAccessToken(null); setUser(null); setPage('dashboard');
    };

    const currentNavigation = useMemo(() => navigation.filter(item => !item.admin || user?.role === 'admin').filter(item => !item.managers || user?.role !== 'driver'), [user]);
    if (loading) return <div className="loading-screen">Открываем LogiCore…</div>;
    if (!user) return <><LoginPage onLogin={setUser} />{authError && <p className="auth-toast">{authError}</p>}</>;

    let content;
    if (page === 'dashboard') content = <Dashboard user={user} />;
    else if (page === 'trips') content = <TripPage key="trips" user={user} token={user.guid} />;
    else if (page === 'reports' && user.role !== 'driver') content = <ReportsPage />;
    else if (page === 'users' && user.role === 'admin') content = <UsersPage token={user.guid} />;
    else if (referenceConfig[page] && user.role !== 'driver') content = <ReferencePage key={page} resource={page} token={user.guid} />;
    else content = <Dashboard user={user} />;

    return <div className="app-shell">
        <aside className="sidebar">
            <div className="sidebar-brand"><span className="brand-mark small-mark">L</span><div><strong>LogiCore</strong><small>Учет автопарка</small></div></div>
            <p className="nav-caption">РАБОЧЕЕ ПРОСТРАНСТВО</p>
            <nav>{currentNavigation.map(item => <button key={item.key} className={`nav-item ${page === item.key ? 'active' : ''}`} onClick={() => setPage(item.key)}><span className="nav-icon">{item.icon}</span>{item.title}</button>)}</nav>
            <div className="sidebar-bottom"><span className="avatar">{user.name.slice(0, 1).toUpperCase()}</span><div className="user-summary"><strong>{user.name}</strong><small>{roleNames[user.role]}</small></div><button className="logout-button" title="Выйти" onClick={logout}>↪</button></div>
        </aside>
        <main className="main-area">
            <header className="topbar"><div><span className="breadcrumb">LogiCore</span><span className="breadcrumb-separator">/</span><strong>{currentNavigation.find(item => item.key === page)?.title || 'Рабочая область'}</strong></div><div className="topbar-user"><span className="online-dot" />Система активна</div></header>
            <div className="content-area">{content}</div>
        </main>
    </div>;
}
