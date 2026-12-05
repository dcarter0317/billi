import { useState, useMemo, useEffect } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { usePreferences } from '../context/UserPreferencesContext';
import { getPayPeriodInterval } from '../utils/date';
import { useLocalDay } from './useLocalDay';
import { FilterPeriod, BillStatusFilter, parseBillStatusFilter } from '../types';

/**
 * Shared filter state used by Home, Bills, and History screens.
 * Encapsulates period, month, category, and search state along with
 * the derived pay-period intervals.
 */
export function useBillFilters(defaultPeriod: FilterPeriod = 'all') {
    const { preferences } = usePreferences();
    // Today, refreshed at local midnight, so the pay period windows move on their own
    const today = useLocalDay();

    const [filterPeriod, setFilterPeriod] = useState<FilterPeriod>(defaultPeriod);
    const [selectedMonth, setSelectedMonth] = useState(-1);
    const [showMonthMenu, setShowMonthMenu] = useState(false);
    const [selectedCategory, setSelectedCategory] = useState<string>('All');
    const [showCategoryMenu, setShowCategoryMenu] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    // The Home overdue row opens the Bills tab with `status=overdue`; `at` changes on every tap so a
    // repeat tap applies the filter again. An unknown value falls back to All.
    const params = useLocalSearchParams<{ status?: string; at?: string }>();
    const router = useRouter();
    const [statusFilter, setStatusFilter] = useState<BillStatusFilter>(() => parseBillStatusFilter(params.status));
    useEffect(() => {
        if (params.status === undefined) return;
        setStatusFilter(parseBillStatusFilter(params.status));
        // The link counts every overdue bill, so clear what could hide them. Later manual changes stay.
        setFilterPeriod('all');
        setSelectedMonth(-1);
        setSelectedCategory('All');
        setSearchQuery('');
        // Applied once: clear the params so a remount or a later visit does not reset what the user chose next
        router.setParams({ status: undefined, at: undefined });
    }, [params.status, params.at]);

    const intervals = useMemo(() => ({
        last: getPayPeriodInterval(preferences.payPeriodStart, preferences.payPeriodOccurrence, -1, preferences.payPeriodSemiMonthlyDays, today),
        this: getPayPeriodInterval(preferences.payPeriodStart, preferences.payPeriodOccurrence, 0, preferences.payPeriodSemiMonthlyDays, today),
        next: getPayPeriodInterval(preferences.payPeriodStart, preferences.payPeriodOccurrence, 1, preferences.payPeriodSemiMonthlyDays, today),
    }), [preferences.payPeriodStart, preferences.payPeriodOccurrence, preferences.payPeriodSemiMonthlyDays, today]);

    return {
        filterPeriod,
        setFilterPeriod,
        selectedMonth,
        setSelectedMonth,
        showMonthMenu,
        setShowMonthMenu,
        selectedCategory,
        setSelectedCategory,
        showCategoryMenu,
        setShowCategoryMenu,
        searchQuery,
        setSearchQuery,
        statusFilter,
        setStatusFilter,
        intervals,
        preferences,
    };
}

export type BillFilters = ReturnType<typeof useBillFilters>;
