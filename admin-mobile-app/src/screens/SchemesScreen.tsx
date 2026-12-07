import React, { useCallback, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Modal,
  TextInput,
  ScrollView,
  Switch,
  RefreshControl,
  ActivityIndicator,
  Alert,
  Platform,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { apiRequest, getMemoryCache, setMemoryCache } from '../api/client';
import { COLORS } from '../theme/colors';

interface AdminScheme {
  _id: string;
  title: string;
  description: string;
  badge: string;
  startDate: string;
  endDate: string;
  targetQty: number;
  rewardTitle: string;
  rewardDescription: string;
  isActive: boolean;
}

export function SchemesScreen() {
  const initialCache = getMemoryCache<AdminScheme[]>('schemes_list');
  const [schemes, setSchemes] = useState<AdminScheme[]>(initialCache ?? []);
  const [loading, setLoading] = useState(!initialCache);
  const [refreshing, setRefreshing] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<AdminScheme | null>(null);
  const [form, setForm] = useState({
    title: '',
    description: '',
    badge: 'ACTIVE SCHEME',
    startDate: new Date().toISOString().slice(0, 10),
    endDate: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
    targetQty: '100',
    rewardTitle: '',
    rewardDescription: '',
    isActive: true,
  });
  const [saving, setSaving] = useState(false);
  const lastFetchedRef = useRef(0);

  const loadSchemes = useCallback(async (force = false) => {
    const cached = getMemoryCache<AdminScheme[]>('schemes_list');
    if (cached) {
      setSchemes(cached);
      setLoading(false);
    }
    if (!force && cached && Date.now() - lastFetchedRef.current < 15_000) {
      setRefreshing(false);
      return;
    }
    try {
      const res = await apiRequest<{ schemes: AdminScheme[] }>('/api/admin/schemes');
      setSchemes(res.schemes);
      setMemoryCache('schemes_list', res.schemes);
      lastFetchedRef.current = Date.now();
    } catch (err) {
      if (!cached) {
        Alert.alert('Error', err instanceof Error ? err.message : 'Failed to load schemes');
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadSchemes(false);
    }, [loadSchemes])
  );

  function openAdd() {
    setEditing(null);
    setForm({
      title: '',
      description: '',
      badge: 'ACTIVE SCHEME',
      startDate: new Date().toISOString().slice(0, 10),
      endDate: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
      targetQty: '100',
      rewardTitle: '',
      rewardDescription: '',
      isActive: true,
    });
    setModalOpen(true);
  }

  function openEdit(s: AdminScheme) {
    setEditing(s);
    setForm({
      title: s.title,
      description: s.description,
      badge: s.badge,
      startDate: s.startDate.slice(0, 10),
      endDate: s.endDate.slice(0, 10),
      targetQty: String(s.targetQty),
      rewardTitle: s.rewardTitle,
      rewardDescription: s.rewardDescription,
      isActive: s.isActive,
    });
    setModalOpen(true);
  }

  async function saveScheme() {
    if (!form.title.trim() || !form.rewardTitle.trim()) {
      Alert.alert('Required', 'Title and Reward Title are required.');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        ...form,
        targetQty: Math.max(1, Number(form.targetQty) || 1),
        description: form.description.trim() || form.title.trim(),
        rewardDescription: form.rewardDescription.trim() || form.rewardTitle.trim(),
      };
      if (editing) {
        await apiRequest(`/api/admin/schemes/${editing._id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      } else {
        await apiRequest('/api/admin/schemes', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
      setModalOpen(false);
      await loadSchemes(true);
    } catch (err) {
      Alert.alert('Save Error', err instanceof Error ? err.message : 'Unable to save scheme');
    } finally {
      setSaving(false);
    }
  }

  function deleteScheme(s: AdminScheme) {
    Alert.alert('Delete Scheme?', `Delete "${s.title}"?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await apiRequest(`/api/admin/schemes/${s._id}`, { method: 'DELETE' });
            await loadSchemes(true);
          } catch (err) {
            Alert.alert('Delete Error', err instanceof Error ? err.message : 'Unable to delete scheme');
          }
        },
      },
    ]);
  }

  return (
    <View style={{ flex: 1, backgroundColor: COLORS.bg }}>
      <View style={styles.header}>
        <Text style={styles.title}>Retailer Schemes</Text>
        <TouchableOpacity style={styles.addBtn} onPress={openAdd}>
          <Ionicons name="add" size={18} color={COLORS.white} />
          <Text style={{ color: COLORS.white, fontWeight: '800', fontSize: 12 }}>New Scheme</Text>
        </TouchableOpacity>
      </View>

      {loading && schemes.length === 0 ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={COLORS.orange} />
        </View>
      ) : (
        <FlatList
          data={schemes}
          keyExtractor={(item) => item._id}
          initialNumToRender={10}
          maxToRenderPerBatch={10}
          windowSize={7}
          removeClippedSubviews={Platform.OS === 'android'}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                loadSchemes(true);
              }}
            />
          }
          contentContainerStyle={{ padding: 14, gap: 10 }}
          renderItem={({ item }) => (
            <View style={styles.card}>
              <View style={styles.rowBetween}>
                <Text style={styles.sTitle}>{item.title}</Text>
                <Text style={[styles.badge, { color: item.isActive ? COLORS.success : COLORS.textMuted }]}>
                  {item.isActive ? 'ACTIVE' : 'ENDED'}
                </Text>
              </View>
              <Text style={styles.meta}>
                Target: {item.targetQty} pcs • {item.startDate.slice(0, 10)} → {item.endDate.slice(0, 10)}
              </Text>
              <Text style={styles.reward}>Reward: {item.rewardTitle}</Text>
              <View style={styles.actions}>
                <TouchableOpacity style={[styles.btn, { backgroundColor: COLORS.navy }]} onPress={() => openEdit(item)}>
                  <Text style={styles.btnText}>Edit</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[styles.btn, { backgroundColor: COLORS.danger }]} onPress={() => deleteScheme(item)}>
                  <Text style={styles.btnText}>Delete</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}
        />
      )}

      <Modal visible={modalOpen} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <ScrollView contentContainerStyle={styles.modalCard}>
            <Text style={styles.modalTitle}>{editing ? 'Edit Scheme' : 'Create Scheme'}</Text>
            <Text style={styles.label}>Title *</Text>
            <TextInput style={styles.input} value={form.title} onChangeText={(v) => setForm((f) => ({ ...f, title: v }))} />
            <Text style={styles.label}>Target Quantity (pcs) *</Text>
            <TextInput style={styles.input} keyboardType="number-pad" value={form.targetQty} onChangeText={(v) => setForm((f) => ({ ...f, targetQty: v }))} />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>Start (YYYY-MM-DD)</Text>
                <TextInput style={styles.input} value={form.startDate} onChangeText={(v) => setForm((f) => ({ ...f, startDate: v }))} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>End (YYYY-MM-DD)</Text>
                <TextInput style={styles.input} value={form.endDate} onChangeText={(v) => setForm((f) => ({ ...f, endDate: v }))} />
              </View>
            </View>
            <Text style={styles.label}>Reward Title *</Text>
            <TextInput style={styles.input} value={form.rewardTitle} onChangeText={(v) => setForm((f) => ({ ...f, rewardTitle: v }))} />
            <Text style={styles.label}>Reward Details</Text>
            <TextInput style={styles.input} value={form.rewardDescription} onChangeText={(v) => setForm((f) => ({ ...f, rewardDescription: v }))} />
            <Text style={styles.label}>Description</Text>
            <TextInput style={styles.input} value={form.description} onChangeText={(v) => setForm((f) => ({ ...f, description: v }))} />
            <View style={styles.rowBetween}>
              <Text style={styles.label}>Active Scheme</Text>
              <Switch value={form.isActive} onValueChange={(v) => setForm((f) => ({ ...f, isActive: v }))} />
            </View>
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
              <TouchableOpacity style={[styles.mBtn, { backgroundColor: '#E2E8F0' }]} onPress={() => setModalOpen(false)}>
                <Text style={{ fontWeight: '700' }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.mBtn, { backgroundColor: COLORS.orange }]} disabled={saving} onPress={saveScheme}>
                <Text style={{ fontWeight: '800', color: COLORS.white }}>{saving ? 'Saving...' : 'Save Scheme'}</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { backgroundColor: COLORS.navy, paddingTop: 48, paddingBottom: 14, paddingHorizontal: 14, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { color: COLORS.white, fontSize: 20, fontWeight: '900' },
  addBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: COLORS.orange, paddingHorizontal: 11, paddingVertical: 7, borderRadius: 9 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  card: { backgroundColor: COLORS.white, borderRadius: 14, padding: 14, borderWidth: 1, borderColor: COLORS.border, gap: 4 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sTitle: { fontSize: 15, fontWeight: '800', color: COLORS.navy, flex: 1 },
  badge: { fontSize: 11, fontWeight: '900' },
  meta: { fontSize: 12, color: COLORS.textMuted },
  reward: { fontSize: 12, fontWeight: '700', color: COLORS.orangeDark },
  actions: { flexDirection: 'row', gap: 8, marginTop: 8 },
  btn: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8 },
  btnText: { color: COLORS.white, fontSize: 11, fontWeight: '800' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(6,19,38,0.6)', justifyContent: 'center', padding: 14 },
  modalCard: { backgroundColor: COLORS.white, borderRadius: 16, padding: 18, gap: 8 },
  modalTitle: { fontSize: 18, fontWeight: '800', color: COLORS.navy },
  label: { fontSize: 12, fontWeight: '700', color: COLORS.navy, marginTop: 4 },
  input: { borderWidth: 1, borderColor: COLORS.border, borderRadius: 9, paddingHorizontal: 10, paddingVertical: 8, fontSize: 14 },
  mBtn: { flex: 1, padding: 12, borderRadius: 10, alignItems: 'center' },
});
