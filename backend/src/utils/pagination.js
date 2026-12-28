const getPagination = (query = {}) => {
    const parse = (value, fallback, max) => {
        const parsed = Number.parseInt(value, 10);
        if (!Number.isInteger(parsed) || parsed < 1) return fallback;
        return Math.min(parsed, max);
    };

    const page = parse(query.page, 1, 10000);
    const limit = parse(query.limit, 20, 100);

    return {
        page,
        limit,
        skip: (page - 1) * limit,
    };
};

const buildPagination = ({ page, limit, total }) => ({
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit) || 0,
});

module.exports = { getPagination, buildPagination };