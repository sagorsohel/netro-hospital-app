import React, { useEffect } from 'react';
import { Stack } from 'expo-router/stack';
import { useDispatch } from 'react-redux';
import { useGetCustomerMeQuery } from '../../store/api/customerApi';
import { customerProfileUpdated } from '../../store/slices/authSlice';
import { saveCustomerPatch } from '../../store/session';
import { COLORS } from '../../constants/theme';
import { useMedicineAlarms } from '../../lib/use-medicine-alarms';
import { MedicineAlarm } from '../../components/medicine-alarm';

/** Customer app: Order / Orders / Medicine / Profile tabs, plus order tracking on top */
export default function CustomerLayout() {
  const dispatch = useDispatch();
  const { data } = useGetCustomerMeQuery(undefined, { refetchOnMountOrArgChange: 60, refetchOnFocus: true });
  useEffect(() => {
    if (!data) return;
    dispatch(customerProfileUpdated(data));
    dispatch(saveCustomerPatch(data));
  }, [data, dispatch]);

  // medicine alarms set by the main branch
  const { alarm, closeAlarm } = useMedicineAlarms();

  return (
    <>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: COLORS.paper } }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="order/[id]" options={{ animation: 'slide_from_right' }} />
      </Stack>
      <MedicineAlarm alarm={alarm} onClose={closeAlarm} />
    </>
  );
}
