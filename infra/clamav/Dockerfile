# Virus scanner for local development and CI. The image `clamav/clamav` has no arm64 build.
FROM clamav/clamav-debian@sha256:cae7b04f62d66416f2355847b4b300df1d6c18244a15cc6ec1733665eafac9a4
COPY clamd.conf /etc/clamav/clamd.conf
COPY msrp-test.ndb /opt/msrp-test.ndb
# The signatures are in a volume, which an image never changes after its first use. The start
# script takes ownership of that directory, so nothing in it can be mounted read-only.
ENTRYPOINT ["sh", "-c", "cp /opt/msrp-test.ndb /var/lib/clamav/ && exec /init"]
