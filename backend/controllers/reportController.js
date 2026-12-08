import {
  getDashboardAdminInternetAggregate,
  getDashboardAdminKoperasiAggregate,
  getDashboardAdminLingkunganAggregate,
  getDashboardAdminPembangunanAggregate,
  getDashboardBendaharaIuranWajibAggregate,
  getDashboardAdminSosialByMonth,
  getFinanceRecapByMonth,
  getTotalKasSemuaTerkini,
  getKasUmumSnapshot,
  getTop10PenunggakIuranWajib,
  getTrenIuranWajib6Bulan,
  getIuranBulananByWarga,
  getInternetBulananByWargaByMonthKey,
  getKoperasiBulananByWarga,
  getLingkunganBulananByWargaByMonthKey,
  getMyContributionDetail,
  getActiveLoanProgressByWarga,
  getJimpitanBulananByWarga,
  getJimpitanHarianByWarga,
  getLaporanBulananByMonth,
  isJimpitanMember,
  isInternetMember,
  isLingkunganMember,
  isKoperasiMember,
  isTabunganMember,
  getWargaFinancialSnapshot
} from '../models/reportModel.js';
import { getLatestMembershipRequestStatusMap } from '../models/membershipRequestModel.js';
import { getDashboardAdminJimpitan, getEffectiveJimpitanMode } from '../models/jimpitanModel.js';
import { listVisibleSpecialBillsForWarga } from '../models/specialBillModel.js';
import { getCacheJson, setCacheJson } from '../services/cacheService.js';

const JIMPITAN_TARGET_BULANAN = 15000;
const IURAN_WAJIB_TARGET = 30000;
const INTERNET_TARGET_BULANAN = 60000;
const LINGKUNGAN_TARGET_BULANAN = Number(process.env.LINGKUNGAN_TARGET_BULANAN || 60000);
const PEMBANGUNAN_MINIMAL_BULANAN = 5000;
const DASHBOARD_CACHE_TTL_SECONDS = 300;

export async function myContributionDetail(req, res) {
  try {
    const moduleKey = String(req.query.module || '').trim().toLowerCase();
    const month = String(req.query.month || '').trim();
    const untilMonth = /^\d{4}-(0[1-9]|1[0-2])$/.test(month) ? month : new Date().toISOString().slice(0, 7);
    const data = await getMyContributionDetail({
      userId: req.user.user_id,
      moduleKey,
      untilMonth
    });
    return res.json({ success: true, data });
  } catch (err) {
    return res.status(400).json({ success: false, message: err.message || 'Gagal memuat detail iuran' });
  }
}

export async function dashboardWargaInternet(req, res) {
  const userId = req.user.user_id;
  const month = String(req.query.month || '').trim();
  const monthFilter = /^\d{4}-(0[1-9]|1[0-2])$/.test(month) ? month : null;
  const cacheKey = `dashboard:warga:internet:${String(userId)}:${monthFilter || 'current'}`;

  try {
    const cached = await getCacheJson(cacheKey);
    if (cached) {
      res.set('X-Cache', 'HIT');
      return res.json(cached);
    }
    res.set('X-Cache', 'MISS');

    // Membership is the gate: nonmembers should not wait for payment history.
    const isMember = await isInternetMember(userId);
    const amount = isMember
      ? await getInternetBulananByWargaByMonthKey(userId, monthFilter)
      : 0;
    const internet_bulan_ini = Number(amount || 0);
    const internet_status = !isMember ? 'NON_MEMBER'
      : internet_bulan_ini < INTERNET_TARGET_BULANAN ? 'MENUNGGAK'
      : internet_bulan_ini === INTERNET_TARGET_BULANAN ? 'PAS' : 'LEBIH';
    const payload = { success: true, data: { internet_bulan_ini, internet_target_bulanan: INTERNET_TARGET_BULANAN, internet_is_member: isMember, internet_status } };
    await setCacheJson(cacheKey, payload, DASHBOARD_CACHE_TTL_SECONDS);
    return res.json(payload);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: 'Gagal memuat ringkasan Internet' });
  }
}

export async function dashboardWargaFinance(req, res) {
  const userId = req.user.user_id;
  const cacheKey = `dashboard:warga:finance:${String(userId)}`;

  try {
    const cached = await getCacheJson(cacheKey);
    if (cached) {
      res.set('X-Cache', 'HIT');
      return res.json(cached);
    }
    res.set('X-Cache', 'MISS');

    const [internetMember, lingkunganMember, tabunganMember, totalKasSemuaTerkini, kasUmum] = await Promise.all([
      isInternetMember(userId),
      isLingkunganMember(userId),
      isTabunganMember(userId),
      getTotalKasSemuaTerkini(),
      getKasUmumSnapshot()
    ]);
    const snapshot = await getWargaFinancialSnapshot(userId, {
      includeInternet: internetMember,
      includeLingkungan: lingkunganMember,
      includeTabungan: tabunganMember
    });
    const payload = {
      success: true,
      data: {
        iuran_tunggakan_bulan_ini: Number(snapshot?.iuran_tunggakan_bulan_ini || 0),
        iuran_tunggakan_bulan_count: Number(snapshot?.iuran_tunggakan_bulan_count || 0),
        internet_tunggakan_total: Number(snapshot?.internet_tunggakan_total || 0),
        internet_tunggakan_bulan_count: Number(snapshot?.internet_tunggakan_bulan_count || 0),
        lingkungan_tunggakan_total: Number(snapshot?.lingkungan_tunggakan_total || 0),
        lingkungan_tunggakan_bulan_count: Number(snapshot?.lingkungan_tunggakan_bulan_count || 0),
        tabungan_saldo: Number(snapshot?.tabungan_saldo || 0),
        total_kas_semua_terkini: Number(totalKasSemuaTerkini || 0),
        kas_umum: {
          kas_bendahara: Number(kasUmum.kas_bendahara || 0),
          kas_sosial: Number(kasUmum.kas_sosial || 0),
          kas_tabungan_pembangunan: Number(kasUmum.kas_tabungan_pembangunan || 0),
          kas_lingkungan: Number(kasUmum.kas_lingkungan || 0),
          kas_internet: Number(kasUmum.kas_internet || 0),
          kas_koperasi: Number(kasUmum.kas_koperasi || 0)
        }
      }
    };
    await setCacheJson(cacheKey, payload, DASHBOARD_CACHE_TTL_SECONDS);
    return res.json(payload);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: 'Gagal memuat ringkasan kas dan saldo' });
  }
}

export async function dashboardWarga(req, res) {
  const user_id = req.user.user_id;
  const month = String(req.query.month || '').trim();
  const monthFilter = /^\d{4}-(0[1-9]|1[0-2])$/.test(month) ? month : null;
  const refresh = String(req.query.refresh || '') === '1';
  const cacheMonth = monthFilter || 'current';
  const cacheKey = `dashboard:warga:base:${String(user_id)}:${cacheMonth}`;

  try {
    const cached = refresh ? null : await getCacheJson(cacheKey);
    if (cached) {
      res.set('X-Cache', 'HIT');
      return res.json(cached);
    }
    res.set('X-Cache', refresh ? 'BYPASS' : 'MISS');

    const dashboardReferenceDate = monthFilter ? `${monthFilter}-01` : new Date().toISOString().slice(0, 10);

    // Resolve membership before reading module-specific payment histories.
    const [jimpitanMode, jimpitanMemberStatus, iuranRows, specialBills, internetMember, lingkunganMember, koperasiMember, tabunganMember, membershipRequests] = await Promise.all([
      getEffectiveJimpitanMode(dashboardReferenceDate),
      isJimpitanMember(user_id),
      getIuranBulananByWarga(user_id, monthFilter),
      listVisibleSpecialBillsForWarga(user_id),
      isInternetMember(user_id),
      isLingkunganMember(user_id),
      isKoperasiMember(user_id),
      isTabunganMember(user_id),
      getLatestMembershipRequestStatusMap(user_id)
    ]);

    // Skip module-specific payment queries entirely for nonmembers.
    const [lingkunganByMonthKey, koperasiByMonth, loanProgress] = await Promise.all([
      lingkunganMember ? getLingkunganBulananByWargaByMonthKey(user_id, monthFilter) : 0,
      koperasiMember ? getKoperasiBulananByWarga(user_id, monthFilter) : 0,
      getActiveLoanProgressByWarga(user_id)
    ]);

    const isJimpitanPersonalActive = jimpitanMode.mode !== 'SHIFT_TOTAL';
    const jimpitanMember = isJimpitanPersonalActive && jimpitanMemberStatus;
    const [jimpitan_hari_ini, jimpitan_bulan_ini] = jimpitanMember
      ? await Promise.all([
          getJimpitanHarianByWarga(user_id),
          getJimpitanBulananByWarga(user_id, monthFilter)
        ])
      : [0, 0];

    let iuran_wajib_bulan_ini = 0;
    let internet_bulan_ini = 0;
    let lingkungan_bulan_ini = 0;
    let koperasi_bulan_ini = 0;
    let total_optional_bulan_ini = 0;
    const optional_contributions = [];

    iuranRows.forEach((row) => {
      const name = row.name;
      const amount = Number(row.total || 0);
      const isMandatory = row.is_mandatory;

      if (name === 'Iuran Wajib') {
        iuran_wajib_bulan_ini = amount;
        return;
      }

      if (name === 'Jimpitan') {
        return;
      }

      if (name === 'Internet') {
        internet_bulan_ini = amount;
      }

      if (['Lingkungan', 'Sampah', 'Iuran Sampah'].includes(name)) {
        lingkungan_bulan_ini = amount;
      }
      if (name === 'Koperasi') {
        koperasi_bulan_ini = amount;
      }

      const isInternetContribution = name === 'Internet';
      const isLingkunganContribution = ['Lingkungan', 'Sampah', 'Iuran Sampah'].includes(name);
      const isKoperasiContribution = name === 'Koperasi';
      const isActiveOptionalMember =
        (!isInternetContribution || internetMember) &&
        (!isLingkunganContribution || lingkunganMember) &&
        (!isKoperasiContribution || koperasiMember);

      if (!isMandatory && isActiveOptionalMember) {
        total_optional_bulan_ini += amount;
        optional_contributions.push({
          name,
          is_mandatory: Boolean(isMandatory),
          amount
        });
      }
    });

    const total_kontribusi_bulan_ini =
      jimpitan_bulan_ini + iuran_wajib_bulan_ini + total_optional_bulan_ini;
    // Internet bulanan dimuat melalui endpoint terpisah agar ringkasan utama
    // dapat dikirim tanpa menunggu kalkulasi Internet selesai.
    internet_bulan_ini = 0;
    // Lingkungan operasional mengacu ke month_key pada lh_payments.
    lingkungan_bulan_ini = Number(lingkunganByMonthKey || 0);
    // Koperasi operasional bisa tercatat sebagai iuran biasa atau pembayaran angsuran.
    koperasi_bulan_ini = Number(koperasiByMonth || 0);

    let internet_status = 'NON_MEMBER';
    if (internetMember) {
      if (internet_bulan_ini < INTERNET_TARGET_BULANAN) internet_status = 'MENUNGGAK';
      else if (internet_bulan_ini === INTERNET_TARGET_BULANAN) internet_status = 'PAS';
      else internet_status = 'LEBIH';
    }

    let lingkungan_status = 'NON_MEMBER';
    if (lingkunganMember) {
      if (lingkungan_bulan_ini < LINGKUNGAN_TARGET_BULANAN) lingkungan_status = 'MENUNGGAK';
      else if (lingkungan_bulan_ini === LINGKUNGAN_TARGET_BULANAN) lingkungan_status = 'PAS';
      else lingkungan_status = 'LEBIH';
    }

    const payload = {
      success: true,
      data: {
        jimpitan_hari_ini,
        jimpitan_bulan_ini,
        jimpitan_is_member: jimpitanMember,
        jimpitan_mode: jimpitanMode.mode,
        iuran_wajib_bulan_ini,
        optional_contributions,
        total_optional_bulan_ini,
        total_kontribusi_bulan_ini,
        target_kontribusi_dasar: (isJimpitanPersonalActive ? JIMPITAN_TARGET_BULANAN : 0) + IURAN_WAJIB_TARGET,
        target_jimpitan_bulanan: JIMPITAN_TARGET_BULANAN,
        target_iuran_wajib: IURAN_WAJIB_TARGET,
        internet_bulan_ini,
        internet_target_bulanan: INTERNET_TARGET_BULANAN,
        internet_is_member: internetMember,
        internet_membership_request: membershipRequests.internet || null,
        internet_status,
        lingkungan_bulan_ini,
        koperasi_bulan_ini,
        lingkungan_target_bulanan: LINGKUNGAN_TARGET_BULANAN,
        lingkungan_is_member: lingkunganMember,
        lingkungan_membership_request: membershipRequests.lingkungan || null,
        lingkungan_status,
        koperasi_is_member: koperasiMember,
        koperasi_membership_request: membershipRequests.koperasi || null,
        tabungan_is_member: tabunganMember,
        tabungan_membership_request: membershipRequests.tabungan || null,
        koperasi_has_loan: Boolean(loanProgress),
        koperasi_loan_monthly_installment: loanProgress
          ? Math.round((Number(loanProgress.total_due_all || 0) / Math.max(Number(loanProgress.tenor_months || 1), 1)) * 100) / 100
          : 0,
        koperasi_loan_paid_installments: Number(loanProgress?.paid_installments || 0),
        koperasi_loan_tenor_months: Number(loanProgress?.tenor_months || 0),
        koperasi_loan_current_installment_no: Number(loanProgress?.current_installment_no || 0),
        iuran_tunggakan_bulan_ini: 0,
        iuran_tunggakan_bulan_count: 0,
        internet_tunggakan_total: 0,
        internet_tunggakan_bulan_count: 0,
        lingkungan_tunggakan_total: 0,
        lingkungan_tunggakan_bulan_count: 0,
        tabungan_saldo: 0,
        total_kas_semua_terkini: 0,
        kas_umum: {
          kas_bendahara: 0,
          kas_sosial: 0,
          kas_tabungan_pembangunan: 0,
          kas_lingkungan: 0,
          kas_internet: 0,
          kas_koperasi: 0
        },
        special_bills: specialBills
      }
    };
    const cacheSaved = await setCacheJson(cacheKey, payload, DASHBOARD_CACHE_TTL_SECONDS);
    res.set('X-Cache-Store', cacheSaved ? 'OK' : 'SKIP');
    return res.json(payload);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false });
  }
}

export async function dashboardAdminPembangunan(_req, res) {
  try {
    const aggregate = await getDashboardAdminPembangunanAggregate();

    return res.json({
      success: true,
      data: {
        minimal_setoran_bulanan: PEMBANGUNAN_MINIMAL_BULANAN,
        setoran_bulan_ini: Number(aggregate?.setoran_bulan_ini || 0),
        pengeluaran_bulan_ini: Math.abs(Number(aggregate?.pengeluaran_bulan_ini || 0)),
        total_setoran_semua_waktu: Number(aggregate?.total_setoran_semua_waktu || 0),
        total_pengeluaran_semua_waktu: Math.abs(Number(aggregate?.total_pengeluaran_semua_waktu || 0)),
        saldo_total: Number(aggregate?.saldo_total || 0)
      }
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false });
  }
}

export async function dashboardAdminInternet(_req, res) {
  try {
    const aggregate = await getDashboardAdminInternetAggregate(INTERNET_TARGET_BULANAN);

    const totalAnggota = Number(aggregate?.total_anggota || 0);
    return res.json({
      success: true,
      data: {
        tarif_bulanan: INTERNET_TARGET_BULANAN,
        total_anggota: totalAnggota,
        target_bulan_ini: totalAnggota * INTERNET_TARGET_BULANAN,
        pemasukan_bulan_ini: Number(aggregate?.pemasukan_bulan_ini || 0),
        total_menunggak: Number(aggregate?.total_menunggak || 0),
        total_pas: Number(aggregate?.total_pas || 0),
        total_lebih: Number(aggregate?.total_lebih || 0)
      }
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false });
  }
}

export async function dashboardAdminKoperasi(_req, res) {
  try {
    const aggregate = await getDashboardAdminKoperasiAggregate();

    return res.json({
      success: true,
      data: {
        total_bulan_ini: Number(aggregate?.total_bulan_ini || 0),
        total_semua_waktu: Number(aggregate?.total_semua_waktu || 0),
        total_anggota: Number(aggregate?.total_anggota || 0),
        catatan: 'Modul simpan-pinjam detail (pinjaman, tenor, angsuran) belum diaktifkan pada skema ini.'
      }
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false });
  }
}

export async function dashboardAdminLingkungan(_req, res) {
  try {
    const aggregate = await getDashboardAdminLingkunganAggregate(LINGKUNGAN_TARGET_BULANAN);

    const totalAnggota = Number(aggregate?.total_anggota || 0);
    return res.json({
      success: true,
      data: {
        tarif_bulanan: LINGKUNGAN_TARGET_BULANAN,
        total_anggota: totalAnggota,
        target_bulan_ini: totalAnggota * LINGKUNGAN_TARGET_BULANAN,
        pemasukan_bulan_ini: Number(aggregate?.pemasukan_bulan_ini || 0),
        total_menunggak: Number(aggregate?.total_menunggak || 0),
        total_pas: Number(aggregate?.total_pas || 0),
        total_lebih: Number(aggregate?.total_lebih || 0)
      }
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false });
  }
}

export async function dashboardAdminBendahara(_req, res) {
  try {
    const [aggregate, top10Penunggak, tren6Bulan] = await Promise.all([
      getDashboardBendaharaIuranWajibAggregate(IURAN_WAJIB_TARGET),
      getTop10PenunggakIuranWajib(IURAN_WAJIB_TARGET),
      getTrenIuranWajib6Bulan(IURAN_WAJIB_TARGET)
    ]);
    const totalWarga = Number(aggregate?.total_warga || 0);
    const targetBulanIni = totalWarga * IURAN_WAJIB_TARGET;
    return res.json({
      success: true,
      data: {
        iuran_wajib_target_bulanan: IURAN_WAJIB_TARGET,
        total_warga: totalWarga,
        target_bulan_ini: targetBulanIni,
        pemasukan_bulan_ini: Number(aggregate?.pemasukan_bulan_ini || 0),
        total_menunggak_bulan_ini: Number(aggregate?.total_menunggak_bulan_ini || 0),
        total_pas_bulan_ini: Number(aggregate?.total_pas_bulan_ini || 0),
        total_lebih_bulan_ini: Number(aggregate?.total_lebih_bulan_ini || 0),
        nominal_tunggakan_bulan_ini: Number(aggregate?.nominal_tunggakan_bulan_ini || 0),
        nominal_tunggakan_akumulatif_tahun_berjalan: Number(aggregate?.nominal_tunggakan_akumulatif_tahun_berjalan || 0),
        top_10_penunggak: top10Penunggak.map((row) => ({
          warga_id: row.warga_id,
          nama: row.nama,
          no_hp: row.no_hp,
          iuran_bulan_ini: Number(row.iuran_bulan_ini || 0),
          tunggakan_bulan_ini: Number(row.tunggakan_bulan_ini || 0),
          iuran_tahun_ini: Number(row.iuran_tahun_ini || 0),
          tunggakan_akumulatif: Number(row.tunggakan_akumulatif || 0)
        })),
        tren_6_bulan: tren6Bulan.map((row) => ({
          bulan: row.bulan,
          total_warga: Number(row.total_warga || 0),
          target: Number(row.target || 0),
          pemasukan: Number(row.pemasukan || 0),
          tunggakan: Number(row.tunggakan || 0)
        }))
      }
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false });
  }
}

export async function laporanBulanan(req, res) {
  const { bulan } = req.query;

  try {
    const rows = await getLaporanBulananByMonth(bulan);

    let pemasukan = 0;
    let pengeluaran = 0;

    rows.forEach((r) => {
      if (r.type === 'IN') pemasukan += Number(r.total);
      if (r.type === 'OUT') pengeluaran += Number(r.total);
    });

    return res.json({
      success: true,
      data: {
        pemasukan,
        pengeluaran,
        saldo: pemasukan - pengeluaran
      }
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false });
  }
}

export async function dashboardAdminJimpitan(_req, res) {
  try {
    const data = await getDashboardAdminJimpitan();

    return res.json({
      success: true,
      data
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false });
  }
}

export async function dashboardAdminSosial(req, res) {
  const month = String(req.query.month || '').trim();
  try {
    const data = await getDashboardAdminSosialByMonth(month);
    return res.json({
      success: true,
      data: {
        saldo_total: Number(data.summary?.saldo_total || 0),
        pemasukan_bulan: Number(data.summary?.pemasukan_bulan || 0),
        pengeluaran_bulan: Number(data.summary?.pengeluaran_bulan || 0),
        incomes: (data.incomes || []).map((row) => ({
          id: row.id,
          amount: Number(row.amount || 0),
          status: row.status,
          description: row.description || '',
          created_at: row.created_at,
          created_by_nama: row.created_by_nama || null,
          source_wallet_name: row.source_wallet_name || null
        })),
        expenses: (data.expenses || []).map((row) => ({
          id: row.id,
          amount: Number(row.amount || 0),
          status: row.status,
          description: row.description || '',
          created_at: row.created_at,
          created_by_nama: row.created_by_nama || null
        }))
      }
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false });
  }
}

export async function rekapKeuanganBulanan(req, res) {
  const month = String(req.query.month || '').trim();
  try {
    const rows = await getFinanceRecapByMonth(month);
    return res.json({
      success: true,
      data: rows.map((row) => ({
        wallet_id: row.wallet_id,
        wallet_name: row.wallet_name,
        saldo_akhir: Number(row.saldo_akhir || 0),
        pemasukan_bulan: Number(row.pemasukan_bulan || 0),
        pengeluaran_bulan: Number(row.pengeluaran_bulan || 0)
      }))
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false });
  }
}
